import {
  GameError,
  getGame,
  STAKE_OPTIONS,
  type Cosmetics,
  type AnyGameModule,
  type ChatMessage,
  type GameOutcome,
  type PlayerRef,
  type PublicUser,
  type RoomPlayer,
  type RoomSnapshot,
  type RoomStatus,
  type ServerToClient,
} from '@recess/shared';
import { randomBytes, randomUUID } from 'node:crypto';
import { newRoomCode, secureRng } from '../lib/crypto.js';
import { maskProfanity } from '../lib/errors.js';
import type { EphemeralStore } from '../lib/store.js';
import { isWord } from '../lib/dictionary.js';

/**
 * Authoritative, in-process room manager.
 *
 * Concurrency model: every mutation below is synchronous from validation to
 * broadcast, so within Node's single thread each action is atomic — two players
 * clicking "at the same time" are simply processed one after the other, and the
 * second is validated against the state produced by the first (e.g. "already taken",
 * "not your turn"). The only async work (DB writes for finished matches and the
 * snapshot persistence) never mutates game state.
 *
 * Idempotency / replay: each game action carries a client-generated actionId; the
 * last 64 ids per player are remembered and duplicates are acknowledged without
 * being re-applied. Stale or replayed moves from older states also fail game
 * validation (turn ownership, cell occupancy, one-throw-per-ball…).
 *
 * Recovery: a JSON snapshot of each room is written (debounced) to the ephemeral
 * store. On boot, rooms are restored with every player marked disconnected and a
 * fresh reconnect grace period, so a server restart doesn't wipe live matches.
 */

export type Emit = <E extends keyof ServerToClient>(userId: string, event: E, ...args: Parameters<ServerToClient[E]>) => void;

export interface MatchRecord {
  room: { code: string; gameId: string; config: unknown; startedAt: number };
  players: { id: string; displayName: string; isGuest: boolean }[];
  outcome: GameOutcome;
  /** Present when the match was played for coins. */
  stake?: { amount: number; roundKey: string } | null;
}

export interface RoomHooks {
  /** Persist a finished match; returns the stored match id. */
  recordMatch(rec: MatchRecord): Promise<string | null>;
  /** True if any member of `memberIds` and `userId` have blocked each other. */
  isBlocked(userId: string, memberIds: string[]): Promise<boolean>;
  onRoomCreated?(code: string, gameId: string, hostId: string, isPrivate: boolean): void;
  /** Take the stake from every player into escrow; throws (taking nothing) if anyone can't. */
  holdStakes?(roundKey: string, code: string, gameId: string, userIds: string[], amount: number, names: Record<string, string>): Promise<void>;
  /** Return escrowed stakes for a round that ended without a result. */
  refundStakes?(roundKey: string): Promise<void>;
}

interface Member {
  user: Omit<PublicUser, 'level'> & { cosmetics?: Cosmetics };
  ready: boolean;
  connected: boolean;
  team: 0 | 1 | null;
  spectator: boolean;
  /** Left the running game (forfeited) but may still be watching. */
  forfeited: boolean;
  joinedAt: number;
  lastChatAt: number;
  lastReactAt: number;
}

interface Room {
  code: string;
  gameId: string;
  hostId: string;
  isPrivate: boolean;
  /** Coins each player stakes (private rooms only). */
  stake: number;
  /** Escrow key of the staked game in progress, if any. */
  roundKey: string | null;
  /** Collecting stakes before starting. */
  starting: boolean;
  status: RoomStatus;
  config: unknown;
  members: Map<string, Member>;
  state: unknown | null;
  participants: string[];
  version: number;
  outcome: GameOutcome | null;
  matchId: string | null;
  rematchVotes: Set<string>;
  seenActions: Map<string, string[]>;
  startedAt: number | null;
  createdAt: number;
  chat: ChatMessage[];
  // Not persisted:
  timer: NodeJS.Timeout | null;
  graceTimers: Map<string, NodeJS.Timeout>;
}

export class RoomError extends Error {}

const MAX_SPECTATORS = 20;
const SNAPSHOT_TTL = 6 * 3600;
const LOBBY_GRACE_MS = 30_000;
const EMPTY_ROOM_MS = 5 * 60_000;

export class RoomManager {
  private rooms = new Map<string, Room>();
  private userRoom = new Map<string, string>();
  private persistTimers = new Map<string, NodeJS.Timeout>();
  private emptyTimers = new Map<string, NodeJS.Timeout>();
  private rng = secureRng();

  constructor(
    private emit: Emit,
    private hooks: RoomHooks,
    private store: EphemeralStore,
    private opts: { graceMs: number; log?: { warn(o: object, m: string): void; error(o: object, m: string): void } },
  ) {}

  // ── Queries ───────────────────────────────────────────────────────────────

  roomOf(userId: string): string | null {
    return this.userRoom.get(userId) ?? null;
  }

  has(code: string) {
    return this.rooms.has(code);
  }

  publicInfo(code: string) {
    const r = this.rooms.get(code);
    if (!r) return null;
    return {
      code: r.code,
      gameId: r.gameId,
      status: r.status,
      isPrivate: r.isPrivate,
      players: [...r.members.values()].filter((m) => !m.spectator).length,
      maxPlayers: this.mod(r).meta.maxPlayers,
      host: [...r.members.values()].find((m) => m.user.id === r.hostId)?.user.displayName ?? null,
    };
  }

  listPublic() {
    return [...this.rooms.values()]
      .filter((r) => !r.isPrivate && r.status === 'lobby')
      .map((r) => this.publicInfo(r.code)!)
      .filter((r) => r.players < r.maxPlayers)
      .slice(0, 50);
  }

  stats() {
    return { rooms: this.rooms.size, playing: [...this.rooms.values()].filter((r) => r.status === 'playing').length };
  }

  /** Is this user an active (non-forfeited) participant of an unfinished game? */
  inActiveGame(userId: string): string | null {
    const code = this.userRoom.get(userId);
    const r = code ? this.rooms.get(code) : undefined;
    if (!r || r.status !== 'playing') return null;
    const m = r.members.get(userId);
    return m && !m.spectator && !m.forfeited && r.participants.includes(userId) ? r.code : null;
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  create(user: Member['user'], gameId: string, isPrivate: boolean, rawConfig?: unknown): string {
    const mod = getGame(gameId);
    if (!mod) throw new RoomError('That game isn’t available yet');
    this.ensureFree(user.id);
    // Some games (Truth or Dare) are only for friends: their rooms are always private.
    if (mod.meta.privateOnly) isPrivate = true;
    const config = rawConfig === undefined ? mod.defaultConfig : this.parseConfig(mod, rawConfig);
    let code = newRoomCode();
    while (this.rooms.has(code)) code = newRoomCode();
    const room: Room = {
      code,
      gameId,
      hostId: user.id,
      isPrivate,
      stake: 0,
      roundKey: null,
      starting: false,
      status: 'lobby',
      config,
      members: new Map(),
      state: null,
      participants: [],
      version: 0,
      outcome: null,
      matchId: null,
      rematchVotes: new Set(),
      seenActions: new Map(),
      startedAt: null,
      createdAt: Date.now(),
      chat: [],
      timer: null,
      graceTimers: new Map(),
    };
    this.rooms.set(code, room);
    this.addMember(room, user);
    this.hooks.onRoomCreated?.(code, gameId, user.id, isPrivate);
    this.changed(room);
    return code;
  }

  async join(user: Member['user'], code: string): Promise<void> {
    const pre = this.rooms.get(code);
    if (!pre) throw new RoomError('No room with that code — check it and try again');
    if (pre.members.has(user.id)) {
      // Rejoin (refresh / reconnect): just mark connected and resend state.
      if (pre.members.get(user.id)!.connected) this.changed(pre);
      else this.setConnected(user.id, true);
      return;
    }
    if (await this.hooks.isBlocked(user.id, [...pre.members.keys()])) throw new RoomError('You can’t join this room');
    // Re-read after the await: the room may have changed or closed meanwhile.
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('That room just closed');
    if (room.members.has(user.id)) return;
    this.ensureFree(user.id);
    const players = [...room.members.values()].filter((m) => !m.spectator).length;
    const asSpectator = room.status !== 'lobby' || players >= this.mod(room).meta.maxPlayers;
    if (asSpectator && [...room.members.values()].filter((m) => m.spectator).length >= MAX_SPECTATORS) throw new RoomError('This room is full');
    if (asSpectator && room.status === 'lobby') throw new RoomError('This room is full');
    this.addMember(room, user, asSpectator);
    this.systemChat(room, `${user.displayName} joined${asSpectator ? ' to watch' : ''}`);
    this.changed(room);
  }

  leave(userId: string, reason: 'left' | 'kicked' | 'timeout' = 'left') {
    const code = this.userRoom.get(userId);
    const room = code ? this.rooms.get(code) : undefined;
    if (!room) return;
    const m = room.members.get(userId);
    if (!m) return;
    clearTimeout(room.graceTimers.get(userId));
    room.graceTimers.delete(userId);
    this.forfeit(room, userId);
    room.members.delete(userId);
    room.rematchVotes.delete(userId);
    this.userRoom.delete(userId);
    if (room.members.size === 0) return this.close(room, 'Everyone left');
    if (room.hostId === userId) this.pickNewHost(room);
    this.systemChat(room, `${m.user.displayName} ${reason === 'kicked' ? 'was removed' : reason === 'timeout' ? 'disconnected' : 'left'}`);
    this.maybeAutoRematch(room);
    this.changed(room);
  }

  /** Socket connectivity for a user (all their tabs). */
  setConnected(userId: string, connected: boolean) {
    const code = this.userRoom.get(userId);
    const room = code ? this.rooms.get(code) : undefined;
    const m = room?.members.get(userId);
    if (!room || !m || m.connected === connected) return;
    m.connected = connected;
    clearTimeout(room.graceTimers.get(userId));
    room.graceTimers.delete(userId);
    if (!connected) {
      const inGame = room.status === 'playing' && room.participants.includes(userId) && !m.forfeited;
      const ms = inGame ? this.opts.graceMs : LOBBY_GRACE_MS;
      room.graceTimers.set(userId, setTimeout(() => this.leave(userId, 'timeout'), ms));
      this.scheduleEmptyCheck(room);
    }
    this.changed(room);
  }

  // ── Lobby controls ────────────────────────────────────────────────────────

  setReady(userId: string, ready: boolean) {
    const { room, member } = this.ctx(userId);
    if (room.status !== 'lobby') throw new RoomError('The game has already started');
    member.ready = ready;
    this.changed(room);
  }

  setConfig(userId: string, raw: unknown) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status !== 'lobby') throw new RoomError('Settings are locked while playing');
    room.config = this.parseConfig(this.mod(room), raw);
    this.unready(room);
    this.changed(room);
  }

  setGame(userId: string, gameId: string) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status !== 'lobby') throw new RoomError('Finish this game first');
    const mod = getGame(gameId);
    if (!mod) throw new RoomError('That game isn’t available yet');
    const players = [...room.members.values()].filter((m) => !m.spectator).length;
    if (players > mod.meta.maxPlayers) throw new RoomError(`${mod.meta.name} allows at most ${mod.meta.maxPlayers} players`);
    room.gameId = gameId;
    room.config = mod.defaultConfig;
    if (mod.meta.privateOnly) room.isPrivate = true;
    this.assignTeams(room);
    this.unready(room);
    this.changed(room);
  }

  setTeam(userId: string, playerId: string, team: 0 | 1) {
    const { room } = this.ctx(userId);
    if (room.status !== 'lobby') throw new RoomError('Teams are locked while playing');
    if (userId !== room.hostId && userId !== playerId) throw new RoomError('Only the host can move other players');
    const target = room.members.get(playerId);
    if (!target || target.spectator) throw new RoomError('Player not found');
    if (!this.mod(room).meta.teams) throw new RoomError('This game doesn’t use teams');
    target.team = team;
    this.changed(room);
  }

  kick(userId: string, playerId: string) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (playerId === userId) throw new RoomError('You can’t kick yourself');
    const target = room.members.get(playerId);
    if (!target) throw new RoomError('Player not found');
    if (room.status === 'playing' && room.participants.includes(playerId) && !target.forfeited) throw new RoomError('You can only remove players between games');
    this.emit(playerId, 'room:kicked', { reason: 'The host removed you from the room' });
    this.leave(playerId, 'kicked');
  }

  transferHost(userId: string, playerId: string) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    const target = room.members.get(playerId);
    if (!target) throw new RoomError('Player not found');
    room.hostId = playerId;
    this.systemChat(room, `${target.user.displayName} is now the host`);
    this.changed(room);
  }

  start(userId: string) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status === 'playing') throw new RoomError('Already playing');
    const players = [...room.members.values()].filter((m) => !m.spectator);
    const mod = this.mod(room);
    if (players.length < mod.meta.minPlayers) throw new RoomError(`${mod.meta.name} needs at least ${mod.meta.minPlayers} players`);
    if (players.length > mod.meta.maxPlayers) throw new RoomError(`${mod.meta.name} allows at most ${mod.meta.maxPlayers} players`);
    const notReady = players.filter((m) => m.user.id !== room.hostId && !m.ready);
    if (room.status === 'lobby' && notReady.length) throw new RoomError(`Waiting for ${notReady.map((m) => m.user.displayName).join(', ')} to get ready`);
    if (players.some((m) => !m.connected)) throw new RoomError('Someone is disconnected — wait for them or remove them');
    if (room.stake > 0) return this.holdAndBegin(room);
    this.begin(room);
  }

  /** Collect stakes into escrow, then start. Refunds if the room changed while waiting. */
  private async holdAndBegin(room: Room) {
    if (room.starting) throw new RoomError('Starting…');
    if (!this.hooks.holdStakes) throw new RoomError('Coin games aren’t available right now');
    const max = this.mod(room).meta.maxPlayers;
    const players = [...room.members.values()].filter((m) => !m.spectator).sort((a, b) => a.joinedAt - b.joinedAt).slice(0, max);
    const ids = players.map((m) => m.user.id);
    const roundKey = `${room.code}:${Date.now().toString(36)}:${randomBytes(4).toString('hex')}`;
    room.starting = true;
    this.changed(room);
    try {
      await this.hooks.holdStakes(roundKey, room.code, room.gameId, ids, room.stake, Object.fromEntries(players.map((m) => [m.user.id, m.user.displayName])));
    } catch (e) {
      room.starting = false;
      if (this.rooms.get(room.code) === room) this.changed(room);
      throw new RoomError((e as Error).message || 'Couldn’t collect the stakes');
    }
    room.starting = false;
    const now = [...room.members.values()].filter((m) => !m.spectator).sort((a, b) => a.joinedAt - b.joinedAt).slice(0, max);
    const same = this.rooms.get(room.code) === room && room.status !== 'playing' && now.length === ids.length && now.every((m, i) => m.user.id === ids[i] && m.connected);
    if (!same) {
      await this.hooks.refundStakes?.(roundKey);
      if (this.rooms.get(room.code) === room) this.changed(room);
      throw new RoomError('Someone left while the game was starting — stakes returned');
    }
    try {
      room.roundKey = roundKey;
      this.begin(room);
    } catch (e) {
      room.roundKey = null;
      await this.hooks.refundStakes?.(roundKey);
      this.changed(room);
      throw e;
    }
  }

  /** Host sets how many coins everyone plays for (private rooms, registered host). */
  setStake(userId: string, amount: number) {
    const { room, member } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status !== 'lobby') throw new RoomError('Change the stake in the lobby');
    if (room.starting) throw new RoomError('Starting…');
    if (amount > 0 && !room.isPrivate) throw new RoomError('Coin games are for private rooms with friends');
    if (amount > 0 && member.user.isGuest) throw new RoomError('Create a free account to play for coins');
    if (!(STAKE_OPTIONS as readonly number[]).includes(amount)) throw new RoomError('Pick one of the stake options');
    if (amount === room.stake) return;
    room.stake = amount;
    this.unready(room);
    this.systemChat(room, amount ? `${member.user.displayName} set the stake to ${amount} coins each. Winner takes the pot — ready up to accept.` : 'Playing for fun — no coins at stake');
    this.changed(room);
  }

  /** A player's display details or cosmetics changed (shop, settings). */
  updateUser(userId: string, patch: Partial<Pick<Member['user'], 'avatar' | 'displayName' | 'cosmetics'>>) {
    const code = this.userRoom.get(userId);
    const room = code ? this.rooms.get(code) : undefined;
    const m = room?.members.get(userId);
    if (!room || !m) return;
    Object.assign(m.user, patch);
    this.changed(room);
  }

  /** Floating emoji reactions; rate-limited per member, not stored. */
  react(userId: string, emoji: string) {
    const { room, member } = this.ctx(userId);
    const now = Date.now();
    if (now - member.lastReactAt < 400) throw new RoomError('Easy there!');
    member.lastReactAt = now;
    const p = { from: userId, emoji, id: randomUUID() };
    for (const id of room.members.keys()) this.emit(id, 'room:reaction', p);
  }

  /** Escrow keys of staked games currently being played (for the restart sweep). */
  liveRoundKeys(): Set<string> {
    return new Set([...this.rooms.values()].filter((r) => r.status === 'playing' && r.roundKey).map((r) => r.roundKey!));
  }

  /** Start immediately without ready checks (matchmade rooms). */
  forceStart(code: string) {
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('Room not found');
    this.begin(room);
  }

  /** Host sends everyone back to the lobby after a game. */
  toLobby(userId: string) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status === 'playing') throw new RoomError('Finish or abandon this game first');
    this.resetToLobby(room);
    this.changed(room);
  }

  rematch(userId: string, vote: boolean) {
    const { room, member } = this.ctx(userId);
    if (room.status !== 'finished') throw new RoomError('Rematch is available when the game ends');
    if (member.spectator) throw new RoomError('Spectators join the next game automatically');
    if (vote) room.rematchVotes.add(userId);
    else room.rematchVotes.delete(userId);
    if (!this.maybeAutoRematch(room)) this.changed(room);
  }

  chat(userId: string, text: string) {
    const { room, member } = this.ctx(userId);
    const now = Date.now();
    if (now - member.lastChatAt < 700) throw new RoomError('You’re sending messages too quickly');
    member.lastChatAt = now;
    const msg: ChatMessage = { id: randomUUID(), from: userId, name: member.user.displayName, text: maskProfanity(text.slice(0, 200)), at: now };
    room.chat.push(msg);
    if (room.chat.length > 50) room.chat.shift();
    for (const id of room.members.keys()) this.emit(id, 'room:chat', msg);
  }

  recentChat(code: string): ChatMessage[] {
    return this.rooms.get(code)?.chat ?? [];
  }

  // ── Gameplay ──────────────────────────────────────────────────────────────

  /** Apply a player action. Returns {duplicate:true} for replays of an already-applied action id. */
  action(userId: string, actionId: string, raw: unknown): { duplicate: boolean } {
    const { room, member } = this.ctx(userId);
    if (room.status !== 'playing' || !room.state) throw new RoomError('No game in progress');
    if (member.spectator || member.forfeited || !room.participants.includes(userId)) throw new RoomError('You’re watching this game');
    const seen = room.seenActions.get(userId) ?? [];
    if (seen.includes(actionId)) return { duplicate: true };
    const mod = this.mod(room);
    const action = mod.parseAction(raw);
    room.state = mod.apply(room.state, userId, action, this.gameCtx(room));
    seen.push(actionId);
    if (seen.length > 64) seen.shift();
    room.seenActions.set(userId, seen);
    // Real-time steering changes nothing visible until the next server tick (≤66 ms), which
    // broadcasts anyway; sending it twice would only burn bandwidth.
    const steering = mod.meta.realtime && (action as { type?: string }).type === 'input';
    this.afterGameChange(room, !steering);
    return { duplicate: false };
  }

  snapshot(code: string, viewer: string | null): RoomSnapshot | null {
    const room = this.rooms.get(code);
    if (!room) return null;
    const mod = this.mod(room);
    const vm = viewer ? room.members.get(viewer) : undefined;
    const viewAs = vm && !vm.spectator && room.participants.includes(viewer!) ? viewer : null;
    return {
      code: room.code,
      gameId: room.gameId,
      hostId: room.hostId,
      isPrivate: room.isPrivate,
      stake: room.stake,
      ...(room.starting ? { starting: true } : {}),
      status: room.status,
      config: room.config,
      players: [...room.members.values()].map(
        (m): RoomPlayer => ({
          id: m.user.id,
          username: m.user.username,
          displayName: m.user.displayName,
          avatar: m.user.avatar,
          isGuest: m.user.isGuest,
          ready: m.ready,
          connected: m.connected,
          team: m.team,
          spectator: m.spectator || m.forfeited,
          ...(m.user.cosmetics && Object.keys(m.user.cosmetics).length ? { cosmetics: m.user.cosmetics } : {}),
        }),
      ),
      maxPlayers: mod.meta.maxPlayers,
      version: room.version,
      game: room.state ? mod.view(room.state, viewAs) : null,
      activePlayers: room.state && room.status === 'playing' ? mod.activePlayers(room.state) : [],
      deadline: room.state && room.status === 'playing' ? mod.deadline(room.state) : null,
      serverNow: Date.now(),
      outcome: room.outcome,
      rematchVotes: [...room.rematchVotes],
      matchId: room.matchId,
    };
  }

  // ── Persistence / recovery ────────────────────────────────────────────────

  async restore(isOnline: (userId: string) => boolean = () => false): Promise<number> {
    const keys = await this.store.keys('room:');
    let n = 0;
    for (const key of keys) {
      try {
        const raw = await this.store.get(key);
        if (!raw) continue;
        const d = JSON.parse(raw) as Omit<Room, 'members' | 'rematchVotes' | 'seenActions' | 'timer' | 'graceTimers'> & {
          members: [string, Member][];
          rematchVotes: string[];
          seenActions: [string, string[]][];
        };
        if (!getGame(d.gameId) || this.rooms.has(d.code)) continue;
        const room: Room = {
          ...d,
          stake: d.stake ?? 0,
          roundKey: d.roundKey ?? null,
          starting: false,
          members: new Map(d.members.map(([id, m]) => [id, { ...m, connected: false }])),
          rematchVotes: new Set(d.rematchVotes),
          seenActions: new Map(d.seenActions),
          timer: null,
          graceTimers: new Map(),
        };
        this.rooms.set(room.code, room);
        const moved: string[] = [];
        for (const id of room.members.keys()) {
          // Joined a different room here while the previous instance was handing over.
          if (this.userRoom.has(id)) {
            moved.push(id);
            continue;
          }
          this.userRoom.set(id, room.code);
          room.graceTimers.set(id, setTimeout(() => this.leave(id, 'timeout'), this.opts.graceMs));
        }
        for (const id of moved) {
          this.forfeit(room, id);
          room.members.delete(id);
          if (room.hostId === id) this.pickNewHost(room);
        }
        if (room.members.size === 0) {
          this.close(room, 'Everyone left');
          continue;
        }
        this.scheduleTick(room);
        // Players whose socket reconnected before the rooms did.
        for (const id of [...room.members.keys()]) if (isOnline(id)) this.setConnected(id, true);
        n++;
      } catch (e) {
        this.opts.log?.warn({ key, err: (e as Error).message }, 'failed to restore room');
      }
    }
    return n;
  }

  shutdown() {
    for (const room of this.rooms.values()) {
      if (room.timer) clearTimeout(room.timer);
      for (const t of room.graceTimers.values()) clearTimeout(t);
    }
    for (const t of [...this.persistTimers.values(), ...this.emptyTimers.values()]) clearTimeout(t);
  }

  /** Flush pending snapshot writes immediately (graceful shutdown). */
  async flush() {
    const codes = [...this.persistTimers.keys()];
    for (const t of this.persistTimers.values()) clearTimeout(t);
    this.persistTimers.clear();
    await Promise.all(codes.map((c) => this.persistNow(c)));
  }

  // ── Internals ─────────────────────────────────────────────────────────────

  private mod(room: Room): AnyGameModule {
    return getGame(room.gameId)!;
  }

  private parseConfig(mod: AnyGameModule, raw: unknown) {
    try {
      return mod.parseConfig(raw);
    } catch (e) {
      throw new RoomError(e instanceof GameError ? e.message : 'Invalid settings');
    }
  }

  private gameCtx(room: Room) {
    return { rng: this.rng, now: Date.now(), hostId: room.hostId, services: { isWord } };
  }

  private ctx(userId: string) {
    const code = this.userRoom.get(userId);
    const room = code ? this.rooms.get(code) : undefined;
    const member = room?.members.get(userId);
    if (!room || !member) throw new RoomError('You’re not in a room');
    return { room, member };
  }

  private assertHost(room: Room, userId: string) {
    if (room.hostId !== userId) throw new RoomError('Only the host can do that');
  }

  private ensureFree(userId: string) {
    const active = this.inActiveGame(userId);
    if (active) throw new RoomError(`You’re still in a game (room ${active}). Leave it first.`);
    if (this.userRoom.has(userId)) this.leave(userId);
  }

  private addMember(room: Room, user: Member['user'], spectator = false) {
    room.members.set(user.id, {
      user,
      ready: false,
      connected: true,
      team: null,
      spectator,
      forfeited: false,
      joinedAt: Date.now(),
      lastChatAt: 0,
      lastReactAt: 0,
    });
    this.userRoom.set(user.id, room.code);
    clearTimeout(this.emptyTimers.get(room.code));
    this.emptyTimers.delete(room.code);
    if (!spectator) this.assignTeams(room);
  }

  /** Balance unassigned players across two teams for team games. */
  private assignTeams(room: Room) {
    const teams = this.mod(room).meta.teams;
    const players = [...room.members.values()].filter((m) => !m.spectator);
    if (!teams) {
      players.forEach((m) => (m.team = null));
      return;
    }
    for (const m of players) {
      if (m.team !== null) continue;
      const c0 = players.filter((p) => p.team === 0).length;
      const c1 = players.filter((p) => p.team === 1).length;
      m.team = c0 <= c1 ? 0 : 1;
    }
  }

  private unready(room: Room) {
    for (const m of room.members.values()) m.ready = false;
  }

  private pickNewHost(room: Room) {
    const next = [...room.members.values()].sort((a, b) => Number(b.connected) - Number(a.connected) || Number(a.spectator) - Number(b.spectator) || a.joinedAt - b.joinedAt)[0];
    if (next) {
      room.hostId = next.user.id;
      this.systemChat(room, `${next.user.displayName} is now the host`);
    }
  }

  private begin(room: Room) {
    const mod = this.mod(room);
    for (const m of room.members.values()) {
      m.spectator = false;
      m.forfeited = false;
    }
    const all = [...room.members.values()].sort((a, b) => a.joinedAt - b.joinedAt);
    const players = all.slice(0, mod.meta.maxPlayers);
    for (const m of all.slice(mod.meta.maxPlayers)) m.spectator = true;
    this.assignTeams(room);
    const refs: PlayerRef[] = players.map((m) => ({ id: m.user.id, name: m.user.displayName, ...(m.team !== null ? { team: m.team } : {}) }));
    try {
      room.state = mod.init(refs, room.config, this.gameCtx(room));
    } catch (e) {
      throw new RoomError(e instanceof GameError ? e.message : 'Could not start the game');
    }
    room.participants = refs.map((r) => r.id);
    room.status = 'playing';
    room.outcome = null;
    room.matchId = null;
    room.rematchVotes.clear();
    room.seenActions.clear();
    room.startedAt = Date.now();
    this.unready(room);
    this.afterGameChange(room);
  }

  private resetToLobby(room: Room) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    room.status = 'lobby';
    room.state = null;
    room.outcome = null;
    room.matchId = null;
    room.participants = [];
    room.rematchVotes.clear();
    const max = this.mod(room).meta.maxPlayers;
    const ordered = [...room.members.values()].sort((a, b) => a.joinedAt - b.joinedAt);
    ordered.forEach((m, i) => {
      m.forfeited = false;
      m.spectator = i >= max;
    });
    this.assignTeams(room);
    this.unready(room);
  }

  /** Start a rematch once every connected player has voted. */
  private maybeAutoRematch(room: Room): boolean {
    if (room.status !== 'finished') return false;
    const voters = [...room.members.values()].filter((m) => m.connected && !m.spectator && room.participants.includes(m.user.id));
    const mod = this.mod(room);
    if (voters.length < mod.meta.minPlayers || !voters.every((m) => room.rematchVotes.has(m.user.id))) return false;
    if (room.stake > 0) {
      if (room.starting) return true;
      this.holdAndBegin(room).catch((e: Error) => {
        room.rematchVotes.clear();
        if (this.rooms.get(room.code) === room) {
          this.systemChat(room, e.message);
          this.changed(room);
        }
      });
      return true;
    }
    try {
      this.begin(room);
      return true;
    } catch {
      return false;
    }
  }

  private forfeit(room: Room, userId: string) {
    const m = room.members.get(userId);
    if (!m || room.status !== 'playing' || !room.state || !room.participants.includes(userId) || m.forfeited) return;
    m.forfeited = true;
    const mod = this.mod(room);
    if (mod.removePlayer) room.state = mod.removePlayer(room.state, userId, this.gameCtx(room));
    this.afterGameChange(room, false);
  }

  private afterGameChange(room: Room, broadcast = true) {
    const mod = this.mod(room);
    const outcome = room.state ? mod.outcome(room.state) : null;
    if (outcome && room.status === 'playing') this.finish(room, outcome);
    else this.scheduleTick(room);
    if (broadcast) this.changed(room);
  }

  private finish(room: Room, outcome: GameOutcome) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    room.status = 'finished';
    room.outcome = outcome;
    const players = room.participants
      .map((id) => room.members.get(id)?.user ?? null)
      .filter((u): u is Member['user'] => !!u);
    // Include players who already left so their losses still count.
    const known = new Set(players.map((p) => p.id));
    const missing = room.participants.filter((id) => !known.has(id));
    const stateNames = (room.state as { names?: Record<string, string> } | null)?.names ?? {};
    const rec: MatchRecord = {
      room: { code: room.code, gameId: room.gameId, config: room.config, startedAt: room.startedAt ?? Date.now() },
      players: [
        ...players.map((u) => ({ id: u.id, displayName: u.displayName, isGuest: u.isGuest })),
        ...missing.map((id) => ({ id, displayName: stateNames[id] ?? 'Player', isGuest: false })),
      ],
      outcome,
      stake: room.roundKey ? { amount: room.stake, roundKey: room.roundKey } : null,
    };
    room.roundKey = null;
    const code = room.code;
    const startedAt = room.startedAt;
    this.hooks
      .recordMatch(rec)
      .then((matchId) => {
        const r = this.rooms.get(code);
        if (r && r.startedAt === startedAt && matchId) {
          r.matchId = matchId;
          this.changed(r);
        }
      })
      .catch((e) => this.opts.log?.error({ err: (e as Error).message, code }, 'failed to record match'));
  }

  private scheduleTick(room: Room) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    if (room.status !== 'playing' || !room.state) return;
    const deadline = this.mod(room).deadline(room.state);
    if (deadline === null) return;
    const delay = Math.max(0, deadline - Date.now()) + 15;
    room.timer = setTimeout(() => this.runTick(room.code), Math.min(delay, 2 ** 31 - 1));
  }

  private runTick(code: string) {
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.state) return;
    const mod = this.mod(room);
    try {
      if (mod.tick) room.state = mod.tick(room.state, this.gameCtx(room));
      this.afterGameChange(room);
    } catch (e) {
      this.opts.log?.error({ err: (e as Error).message, code }, 'tick failed');
      this.scheduleTick(room);
    }
  }

  private systemChat(room: Room, text: string) {
    const msg: ChatMessage = { id: randomUUID(), from: 'system', name: 'RECESS', text, at: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > 50) room.chat.shift();
    for (const id of room.members.keys()) this.emit(id, 'room:chat', msg);
  }

  /** Every mutation ends here: bump version, broadcast per-viewer snapshots, persist. */
  private changed(room: Room) {
    if (!this.rooms.has(room.code)) return;
    room.version++;
    for (const id of room.members.keys()) {
      const snap = this.snapshot(room.code, id);
      if (snap) this.emit(id, 'room:state', snap);
    }
    this.persistSoon(room.code);
  }

  private scheduleEmptyCheck(room: Room) {
    if ([...room.members.values()].some((m) => m.connected)) return;
    clearTimeout(this.emptyTimers.get(room.code));
    this.emptyTimers.set(
      room.code,
      setTimeout(() => {
        const r = this.rooms.get(room.code);
        if (r && ![...r.members.values()].some((m) => m.connected)) this.close(r, 'Room expired');
      }, Math.max(EMPTY_ROOM_MS, this.opts.graceMs + 1000)),
    );
  }

  private close(room: Room, reason: string) {
    if (room.timer) clearTimeout(room.timer);
    if (room.status === 'playing' && room.roundKey) {
      const key = room.roundKey;
      room.roundKey = null;
      this.hooks.refundStakes?.(key).catch((e: Error) => this.opts.log?.error({ err: e.message, key }, 'stake refund failed'));
    }
    for (const t of room.graceTimers.values()) clearTimeout(t);
    for (const id of room.members.keys()) {
      this.emit(id, 'room:closed', { reason });
      if (this.userRoom.get(id) === room.code) this.userRoom.delete(id);
    }
    this.rooms.delete(room.code);
    clearTimeout(this.persistTimers.get(room.code));
    this.persistTimers.delete(room.code);
    clearTimeout(this.emptyTimers.get(room.code));
    this.emptyTimers.delete(room.code);
    void this.store.del(`room:${room.code}`);
  }

  private persistSoon(code: string) {
    if (this.persistTimers.has(code)) return;
    this.persistTimers.set(
      code,
      setTimeout(
        () => {
          this.persistTimers.delete(code);
          void this.persistNow(code);
        },
        // Real-time games change 15×/s; snapshot them less often.
        this.rooms.get(code) && getGame(this.rooms.get(code)!.gameId)?.meta.realtime ? 2000 : 250,
      ),
    );
  }

  private async persistNow(code: string) {
    const r = this.rooms.get(code);
    if (!r) return;
    const { timer: _t, graceTimers: _g, ...rest } = r;
    const data = { ...rest, members: [...r.members], rematchVotes: [...r.rematchVotes], seenActions: [...r.seenActions] };
    try {
      await this.store.set(`room:${code}`, JSON.stringify(data), SNAPSHOT_TTL);
    } catch (e) {
      this.opts.log?.warn({ err: (e as Error).message, code }, 'snapshot persist failed');
    }
  }
}
