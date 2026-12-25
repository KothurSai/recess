import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { fastifyCookie } from '@fastify/cookie';
import { GameError, clientEvents, type Ack, type ClientEvent, type Cosmetics, type ServerToClient, SERVER_RESTARTING } from '@recess/shared';
import { webOrigins } from '../config.js';
import { SESSION_COOKIE, type Deps } from '../context.js';
import { BusyError, RoomError, RoomManager } from '../rooms/RoomManager.js';
import { isSuspended, sessionFor, touchUser, toPublic, getProfileXp, type UserRow } from '../services/users.js';
import { areFriends, friendIds, isBlockedBetween } from '../services/social.js';
import { recordMatch } from '../services/progression.js';
import { CoinError, balanceOf, cosmeticsFor, holdStakes, refundStakes } from '../services/economy.js';
import { gameRooms, notifications, stakes, userSettings, users } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { Presence } from './presence.js';
import { botSkillFor } from '../services/bots.js';
import { Matchmaker } from './matchmaking.js';
import { sha256 } from '../lib/crypto.js';
import { autoMute } from '../services/moderation.js';
import { saveReplay } from '../services/replays.js';

type Me = { id: string; username: string; displayName: string; avatar: string; isGuest: boolean; cosmetics: Cosmetics };
/** `user` and `me` are shared by all of a person's sockets and updated in place. */
interface SocketData { user: UserRow; me: Me }
type IO = Server<Record<string, never>, ServerToClient, Record<string, never>, SocketData>;

const userRoom = (id: string) => `user:${id}`;

const sessionRoom = (id: string) => `session:${id}`;
const MAX_SOCKETS = 8;

/** Token bucket per person (all their tabs together): ~15 events/s sustained, bursts of 30. */
function rateLimiter() {
  let tokens = 30;
  let last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(30, tokens + ((now - last) / 1000) * 15);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

export function createRealtime(httpServer: HttpServer, deps: Deps) {
  const { db, cfg, log } = deps;
  const io: IO = new Server(httpServer, {
    cors: { origin: webOrigins(cfg), credentials: true },
    // CORS headers don't restrict WebSocket handshakes, so check the browser's Origin here too.
    allowRequest: (req, done) => {
      const origin = req.headers.origin;
      done(null, !origin || webOrigins(cfg).includes(origin) || origin === cfg.API_URL);
    },
    // Consecutive snapshots are nearly identical, so a shared compression window shrinks real-time
    // games by ~90%. Hosts count WebSocket traffic as bandwidth (Render free: 5 GB a month).
    perMessageDeflate: { threshold: 256, zlibDeflateOptions: { level: 1, memLevel: 7, windowBits: 14 } },
    httpCompression: { threshold: 1024 },
    maxHttpBufferSize: 16_000,
    pingInterval: 20_000,
    pingTimeout: 20_000,
    // Brief network blips replay missed packets and keep the same socket.
    connectionStateRecovery: { maxDisconnectionDuration: 30_000, skipMiddlewares: false },
  });

  const presence = new Presence();
  const people = new Map<string, { user: UserRow; me: Me; allow: () => boolean }>();
  /** Tighter limits for events that write to the database or reach other people. */
  const seldom = async (userId: string, what: string, max: number, seconds: number, msg: string) => {
    if ((await deps.store.incr(`rl:${what}:${userId}`, seconds)) > max) throw new RoomError(msg);
  };
  deps.drop = ({ sessions: ids, user }) => {
    // A moment later, so the reply that carries the new cookie arrives first.
    setTimeout(() => {
      for (const id of ids ?? []) io.in(sessionRoom(id)).disconnectSockets(true);
      if (user) io.in(userRoom(user)).disconnectSockets(true);
    }, 50).unref();
  };
  /** Account details changed: every open connection and the current room should know. */
  async function refreshUser(userId: string) {
    const p = people.get(userId);
    if (!p) return;
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (!u) return;
    Object.assign(p.user, u);
    Object.assign(p.me, { username: u.username, displayName: u.displayName, avatar: u.avatar, isGuest: u.isGuest, cosmetics: u.isGuest ? {} : await cosmeticsFor(db, userId) });
    rooms.updateUser(userId, { displayName: u.displayName, avatar: u.avatar, cosmetics: p.me.cosmetics });
  }
  const emitTo = <E extends keyof ServerToClient>(userId: string, event: E, ...args: Parameters<ServerToClient[E]>) => {
    // socket.io's typed emit needs a tuple spread; the cast is safe because args matches the event signature.
    (io.to(userRoom(userId)).emit as (ev: string, ...a: unknown[]) => void)(event, ...args);
  };

  const rooms = new RoomManager(
    emitTo,
    {
      async recordMatch(rec) {
        const { matchId, rewards } = await recordMatch(db, rec, new Date(), { minMatchSeconds: cfg.COIN_MIN_MATCH_SECONDS });
        for (const r of rewards) {
          emitTo(r.userId, 'match:reward', { xp: r.xp, coins: r.coins, breakdown: r.breakdown, balance: r.balance, levelUp: r.levelUp, capped: r.capped, mastery: r.mastery, newCard: r.newCard, packet: r.packet, streak: r.streak });
          emitTo(r.userId, 'wallet:changed', { balance: r.balance });
          for (const a of r.achievements) emitTo(r.userId, 'notify', { kind: 'achievement', title: `${a.icon} ${a.name}`, body: 'Achievement unlocked!' });
          if (r.levelUp) emitTo(r.userId, 'notify', { kind: 'level-up', title: `Level ${r.levelUp}!`, body: `+${r.xp} XP this match` });
          for (const c of r.challenges) emitTo(r.userId, 'notify', { kind: 'info', title: 'Daily challenge complete', body: c });
        }
        if (rec.replay && cfg.REPLAY_DAYS > 0) await saveReplay(db, matchId, { ...rec.replay, winners: rec.outcome.winners }).catch((e: Error) => log.warn({ err: e.message }, 'replay not saved'));
        return matchId;
      },
      async onSpam(userId) {
        const until = await autoMute(db, userId, 5, 'Sent the same or too many messages in a few seconds');
        const p = people.get(userId);
        if (p) p.user.mutedUntil = until;
        emitTo(userId, 'notify', { kind: 'info', title: 'Chat paused for 5 minutes', body: 'That was a lot of messages in a short time.' });
      },
      isBlocked: (userId, members) => isBlockedBetween(db, userId, members),
      async holdStakes(roundKey, code, gameId, ids, amount, names) {
        try {
          await holdStakes(db, roundKey, code, gameId, ids, amount, names);
        } catch (e) {
          if (e instanceof CoinError) throw new RoomError(e.message);
          throw e;
        }
        for (const id of ids) emitTo(id, 'wallet:changed', { balance: await balanceOf(db, id) });
      },
      async refundStakes(roundKey) {
        const staked = await db.select({ userId: stakes.userId }).from(stakes).where(eq(stakes.roundKey, roundKey));
        await refundStakes(db, roundKey);
        for (const u of staked) emitTo(u.userId, 'wallet:changed', { balance: await balanceOf(db, u.userId) });
      },
      botSkill: (ids, gameId) => botSkillFor(db, ids, gameId),
      onRoomCreated(code, gameId, hostId, isPrivate) {
        db.insert(gameRooms).values({ code, gameId, hostId, isPrivate }).catch((e: Error) => log.warn({ err: e.message }, 'room audit insert failed'));
      },
    },
    deps.store,
    { graceMs: cfg.RECONNECT_GRACE_SECONDS * 1000, idleMs: cfg.ROOM_IDLE_MINUTES * 60_000, log },
  );

  const matchmaker = new Matchmaker(
    rooms,
    {
      status: (id, s) => emitTo(id, 'queue:status', s),
      matched: (id, code) => emitTo(id, 'queue:matched', { code }),
    },
    (a, b) => isBlockedBetween(db, a, [b]),
    cfg.BOT_OFFER_SECONDS * 1000,
  );

  async function showsOnline(userId: string) {
    const [s] = await db.select({ show: userSettings.showOnline }).from(userSettings).where(eq(userSettings.userId, userId));
    return s?.show ?? true;
  }

  async function announcePresence(user: UserRow, online: boolean) {
    try {
      if (user.isGuest || !(await showsOnline(user.id))) return;
      for (const f of await friendIds(db, user.id)) emitTo(f, 'presence:update', { userId: user.id, online, inGame: online ? rooms.roomOf(user.id) : null });
    } catch (e) {
      log.warn({ err: (e as Error).message }, 'presence broadcast failed');
    }
  }

  // ── Auth handshake via the httpOnly session cookie ───────────────────────
  io.use(async (socket, next) => {
    try {
      const cookies = fastifyCookie.parse(socket.handshake.headers.cookie ?? '');
      const s = await sessionFor(db, cookies[SESSION_COOKIE]);
      if (!s) return next(new Error('unauthorized'));
      const { user } = s;
      if (isSuspended(user)) return next(new Error('suspended'));
      if (presence.connections(user.id) >= MAX_SOCKETS) return next(new Error('too many connections'));
      const cosmetics = user.isGuest ? {} : await cosmeticsFor(db, user.id);
      const me: Me = { id: user.id, username: user.username, displayName: user.displayName, avatar: user.avatar, isGuest: user.isGuest, cosmetics };
      const known = people.get(user.id);
      if (known) {
        Object.assign(known.user, user);
        Object.assign(known.me, me);
      } else people.set(user.id, { user, me, allow: rateLimiter() });
      const p = people.get(user.id)!;
      socket.data.user = p.user;
      socket.data.me = p.me;
      void socket.join(sessionRoom(sha256(cookies[SESSION_COOKIE]!)));
      next();
    } catch (e) {
      log.warn({ err: (e as Error).message }, 'socket auth failed');
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket: Socket<Record<string, never>, ServerToClient, Record<string, never>, SocketData>) => {
    const user = socket.data.user;
    const me = socket.data.me;
    if (!people.has(user.id)) people.set(user.id, { user, me, allow: rateLimiter() });
    void socket.join(userRoom(user.id));
    const cameOnline = presence.connect(user.id);
    if (cameOnline) void announcePresence(user, true);
    void touchUser(db, user.id).catch(() => undefined);
    rooms.setConnected(user.id, true);
    const allow = people.get(user.id)!.allow;

    /** Register a validated, rate-limited, error-safe handler with an ack callback. */
    function on<E extends ClientEvent>(event: E, handler: (payload: ReturnType<(typeof clientEvents)[E]['parse']>) => unknown | Promise<unknown>) {
      (socket.on as (ev: string, fn: (...a: unknown[]) => void) => void)(event, async (...args: unknown[]) => {
        const ack = (typeof args[args.length - 1] === 'function' ? args.pop() : () => undefined) as (r: Ack) => void;
        if (!allow()) return ack({ ok: false, error: 'Slow down — too many actions' });
        const parsed = clientEvents[event].safeParse(args[0] ?? {});
        if (!parsed.success) return ack({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request' });
        try {
          const data = await handler(parsed.data as ReturnType<(typeof clientEvents)[E]['parse']>);
          // Anything a person does in a room keeps it open. Pages rejoin and sync by themselves, so those don't.
          if ((event.startsWith('room:') || event === 'game:action') && event !== 'room:sync' && event !== 'room:join') rooms.touch(user.id);
          ack({ ok: true, data });
        } catch (e) {
          if (e instanceof BusyError) return ack({ ok: false, error: e.message, busy: e.busy });
          if (e instanceof RoomError || e instanceof GameError) return ack({ ok: false, error: e.message });
          if (e instanceof Error && (event.startsWith('queue:') || event === 'bot:play')) return ack({ ok: false, error: e.message });
          log.error({ err: (e as Error).message, event }, 'socket handler failed');
          ack({ ok: false, error: 'Something went wrong — please try again' });
        }
      });
    }

    on('room:create', async ({ gameId, isPrivate, config }) => {
      await seldom(user.id, 'create', 20, 60, 'That’s a lot of rooms — wait a minute');
      matchmaker.leave(user.id);
      return { code: rooms.create(me, gameId, isPrivate, config) };
    });
    on('room:join', async ({ code }) => {
      matchmaker.leave(user.id);
      // Mid-deploy, this room may still be with the previous server instance.
      if (!rooms.has(code) && !deps.handover?.ready) {
        await deps.handover?.wait(6000);
        if (!rooms.has(code) && !deps.handover?.ready) throw new RoomError(SERVER_RESTARTING);
      }
      await rooms.join(me, code);
      return { code };
    });
    on('room:leave', () => rooms.leave(user.id));
    on('room:sync', () => {
      const code = rooms.roomOf(user.id);
      if (!code) return { code: null };
      const snap = rooms.snapshot(code, user.id);
      if (snap) socket.emit('room:state', snap);
      return { code, chat: rooms.recentChat(code) };
    });
    on('room:stay', () => undefined);
    on('room:ready', ({ ready }) => rooms.setReady(user.id, ready));
    on('room:config', ({ config }) => rooms.setConfig(user.id, config));
    on('room:game', ({ gameId }) => rooms.setGame(user.id, gameId));
    on('room:team', ({ playerId, team }) => rooms.setTeam(user.id, playerId, team));
    on('room:kick', ({ playerId }) => rooms.kick(user.id, playerId));
    on('room:transfer-host', ({ playerId }) => rooms.transferHost(user.id, playerId));
    on('room:start', () => {
      const snap = rooms.roomOf(user.id) ? rooms.snapshot(rooms.roomOf(user.id)!, null) : null;
      if (snap?.status === 'finished') rooms.toLobby(user.id);
      return rooms.start(user.id);
    });
    on('room:stake', ({ amount }) => rooms.setStake(user.id, amount));
    on('room:react', ({ emoji }) => rooms.react(user.id, emoji));
    on('room:call', async ({ url }) => {
      await seldom(user.id, 'call', 10, 60, 'Give it a moment');
      rooms.setCall(user.id, url);
    });
    on('room:lobby', () => rooms.toLobby(user.id));
    on('room:rematch', ({ vote, decline }) => rooms.rematch(user.id, vote, decline));
    on('room:privacy', async ({ isPrivate }) => {
      await seldom(user.id, 'privacy', 10, 60, 'Give it a moment');
      rooms.setPrivacy(user.id, isPrivate);
    });
    on('lobby:join', async ({ gameId }) => {
      await seldom(user.id, 'lobby', 20, 60, 'Give it a moment');
      matchmaker.leave(user.id);
      return rooms.joinLobby(me, gameId);
    });
    on('room:chat', ({ text }) => {
      const until = user.mutedUntil?.getTime() ?? 0;
      if (until > Date.now()) throw new RoomError(`You can’t chat for another ${Math.ceil((until - Date.now()) / 60_000)} min`);
      rooms.chat(user.id, text);
    });
    on('room:invite', async ({ userId }) => {
      const code = rooms.roomOf(user.id);
      if (!code) throw new RoomError('Create or join a room first');
      if (user.isGuest) throw new RoomError('Create an account to invite friends');
      if (!(await areFriends(db, user.id, userId))) throw new RoomError('You can only invite friends');
      await seldom(`${user.id}:${userId}`, 'invite', 1, 30, 'You just invited them. Give them a moment.');
      await seldom(user.id, 'invites', 15, 60, 'That’s a lot of invites — wait a minute');
      rooms.allowBack(user.id, userId);
      const snap = rooms.snapshot(code, null)!;
      const pub = toPublic(user, await getProfileXp(db, user.id));
      emitTo(userId, 'invite:received', { from: pub, code, gameId: snap.gameId });
      await db.insert(notifications).values({ userId, kind: 'invite', title: `${user.displayName} invited you to play`, body: snap.gameId, data: { code, gameId: snap.gameId } });
    });
    on('game:action', ({ actionId, action }) => rooms.action(user.id, actionId, action));
    on('queue:join', ({ gameId }) => matchmaker.join(me, gameId));
    on('bot:play', ({ gameId, level }) => matchmaker.playBot(me, gameId, level));
    on('room:add-bot', (p) => rooms.addBot(user.id, p?.level));
    on('room:bot-level', ({ level }) => rooms.setBotLevel(user.id, level));
    on('queue:leave', () => matchmaker.leave(user.id));

    socket.on('disconnect', () => {
      const wentOffline = presence.disconnect(user.id);
      if (wentOffline) {
        people.delete(user.id);
        matchmaker.leave(user.id);
        rooms.setConnected(user.id, false);
        void announcePresence(user, false);
        void touchUser(db, user.id).catch(() => undefined);
      }
    });
  });

  return { io, rooms, presence, matchmaker, refreshUser };
}

export type Realtime = ReturnType<typeof createRealtime>;
