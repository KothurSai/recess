import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { fastifyCookie } from '@fastify/cookie';
import { GameError, clientEvents, type Ack, type ClientEvent, type Cosmetics, type ServerToClient, SERVER_RESTARTING } from '@recess/shared';
import { webOrigins } from '../config.js';
import { SESSION_COOKIE, type Deps } from '../context.js';
import { RoomError, RoomManager } from '../rooms/RoomManager.js';
import { userForSession, touchUser, toPublic, getProfileXp, type UserRow } from '../services/users.js';
import { areFriends, friendIds, isBlockedBetween } from '../services/social.js';
import { recordMatch } from '../services/progression.js';
import { CoinError, balanceOf, cosmeticsFor, holdStakes, refundStakes } from '../services/economy.js';
import { gameRooms, notifications, stakes, userSettings } from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { Presence } from './presence.js';
import { botSkillFor } from '../services/bots.js';
import { Matchmaker } from './matchmaking.js';

interface SocketData { user: UserRow; cosmetics: Cosmetics }
type IO = Server<Record<string, never>, ServerToClient, Record<string, never>, SocketData>;

const userRoom = (id: string) => `user:${id}`;

/** Token bucket per socket: ~15 events/s sustained, bursts of 30. */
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
          emitTo(r.userId, 'match:reward', { xp: r.xp, coins: r.coins, breakdown: r.breakdown, balance: r.balance, levelUp: r.levelUp, capped: r.capped, mastery: r.mastery });
          emitTo(r.userId, 'wallet:changed', { balance: r.balance });
          for (const a of r.achievements) emitTo(r.userId, 'notify', { kind: 'achievement', title: `${a.icon} ${a.name}`, body: 'Achievement unlocked!' });
          if (r.levelUp) emitTo(r.userId, 'notify', { kind: 'level-up', title: `Level ${r.levelUp}!`, body: `+${r.xp} XP this match` });
          for (const c of r.challenges) emitTo(r.userId, 'notify', { kind: 'info', title: 'Daily challenge complete', body: c });
        }
        return matchId;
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
    { graceMs: cfg.RECONNECT_GRACE_SECONDS * 1000, log },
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
      const user = await userForSession(db, cookies[SESSION_COOKIE]);
      if (!user) return next(new Error('unauthorized'));
      socket.data.user = user;
      socket.data.cosmetics = user.isGuest ? {} : await cosmeticsFor(db, user.id);
      next();
    } catch (e) {
      log.warn({ err: (e as Error).message }, 'socket auth failed');
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket: Socket<Record<string, never>, ServerToClient, Record<string, never>, SocketData>) => {
    const user = socket.data.user;
    const me = { id: user.id, username: user.username, displayName: user.displayName, avatar: user.avatar, isGuest: user.isGuest, cosmetics: socket.data.cosmetics };
    void socket.join(userRoom(user.id));
    const cameOnline = presence.connect(user.id);
    if (cameOnline) void announcePresence(user, true);
    void touchUser(db, user.id).catch(() => undefined);
    rooms.setConnected(user.id, true);
    const allow = rateLimiter();

    /** Register a validated, rate-limited, error-safe handler with an ack callback. */
    function on<E extends ClientEvent>(event: E, handler: (payload: ReturnType<(typeof clientEvents)[E]['parse']>) => unknown | Promise<unknown>) {
      (socket.on as (ev: string, fn: (...a: unknown[]) => void) => void)(event, async (...args: unknown[]) => {
        const ack = (typeof args[args.length - 1] === 'function' ? args.pop() : () => undefined) as (r: Ack) => void;
        if (!allow()) return ack({ ok: false, error: 'Slow down — too many actions' });
        const parsed = clientEvents[event].safeParse(args[0] ?? {});
        if (!parsed.success) return ack({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid request' });
        try {
          const data = await handler(parsed.data as ReturnType<(typeof clientEvents)[E]['parse']>);
          ack({ ok: true, data });
        } catch (e) {
          if (e instanceof RoomError || e instanceof GameError) return ack({ ok: false, error: e.message });
          if (e instanceof Error && (event.startsWith('queue:') || event === 'bot:play')) return ack({ ok: false, error: e.message });
          log.error({ err: (e as Error).message, event }, 'socket handler failed');
          ack({ ok: false, error: 'Something went wrong — please try again' });
        }
      });
    }

    on('room:create', ({ gameId, isPrivate, config }) => {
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
    on('room:lobby', () => rooms.toLobby(user.id));
    on('room:rematch', ({ vote }) => rooms.rematch(user.id, vote));
    on('room:chat', ({ text }) => rooms.chat(user.id, text));
    on('room:invite', async ({ userId }) => {
      const code = rooms.roomOf(user.id);
      if (!code) throw new RoomError('Create or join a room first');
      if (user.isGuest) throw new RoomError('Create an account to invite friends');
      if (!(await areFriends(db, user.id, userId))) throw new RoomError('You can only invite friends');
      const snap = rooms.snapshot(code, null)!;
      const pub = toPublic(user, await getProfileXp(db, user.id));
      emitTo(userId, 'invite:received', { from: pub, code, gameId: snap.gameId });
      await db.insert(notifications).values({ userId, kind: 'invite', title: `${user.displayName} invited you to play`, body: snap.gameId, data: { code, gameId: snap.gameId } });
    });
    on('game:action', ({ actionId, action }) => rooms.action(user.id, actionId, action));
    on('queue:join', ({ gameId }) => matchmaker.join(me, gameId));
    on('bot:play', ({ gameId }) => matchmaker.playBot(me, gameId));
    on('room:add-bot', () => rooms.addBot(user.id));
    on('queue:leave', () => matchmaker.leave(user.id));

    socket.on('disconnect', () => {
      const wentOffline = presence.disconnect(user.id);
      if (wentOffline) {
        matchmaker.leave(user.id);
        rooms.setConnected(user.id, false);
        void announcePresence(user, false);
        void touchUser(db, user.id).catch(() => undefined);
      }
    });
  });

  return { io, rooms, presence, matchmaker };
}

export type Realtime = ReturnType<typeof createRealtime>;
