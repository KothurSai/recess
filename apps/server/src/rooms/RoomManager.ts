import { nameAmong } from '../services/names.js';
import { PUBLIC_ROUND } from '../services/economy.js';
import { Recorder, type Seat } from '../services/replays.js';
import { dealer, hasReplay,
  BOT_BRAINS,
  BOT_PERSONAS,
  GameError,
  botTableSize,
  consult,
  fire,
  newSeat,
  LEVEL_SKILL,
  type BotLevel,
  type BotPast,
  getGame,
  STAKE_OPTIONS,
  REACTIONS,
  callUrl,
  type Cosmetics,
  type AnyGameModule,
  type BotSeat,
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
import { SeenMemory } from './seen.js';
import { botWords, isWord } from '../lib/dictionary.js';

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
  /** Bots at the table. With only one person playing, the match is unranked. */
  bots?: { id: string; name: string }[];
  /** Present when the match was played for coins. */
  stake?: { amount: number; roundKey: string } | null;
  /** What a spectator saw after each move (JSON), for replays. */
  replay?: { frames: string[]; seats: Seat[] };
}

export interface RoomHooks {
  /** Persist a finished match; returns the stored match id. */
  recordMatch(rec: MatchRecord): Promise<string | null>;
  /** True if any member of `memberIds` and `userId` have blocked each other. */
  isBlocked(userId: string, memberIds: string[]): Promise<boolean>;
  /** Someone is flooding the chat. */
  onSpam?(userId: string): Promise<void>;
  onRoomCreated?(code: string, gameId: string, hostId: string, isPrivate: boolean): void;
  /** Take the stake from every player into escrow; throws (taking nothing) if anyone can't. */
  holdStakes?(roundKey: string, code: string, gameId: string, userIds: string[], amount: number, names: Record<string, string>): Promise<void>;
  /** Hidden bot strength (0–1) to suit these players at this game. Never sent to clients. */
  botSkill?(userIds: string[], gameId: string): Promise<number>;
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
  bot: boolean;
  /** The player's own display name; `user.displayName` may carry a number to tell namesakes apart. */
  ownName: string;
  joinedAt: number;
  lastChatAt: number;
  lastReactAt: number;
  /** Recent chat lines, for spotting floods. */
  said?: { at: number; text: string }[];
}

interface Room {
  code: string;
  gameId: string;
  hostId: string;
  isPrivate: boolean;
  /** Paired by “Find an opponent”: 1v1, so never listed. */
  matched?: boolean;
  /** Coins each player stakes. */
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
  rematchDeclined?: string[];
  seenActions: Map<string, string[]>;
  startedAt: number | null;
  createdAt: number;
  /** When a person last did something here (bots, timers and dropped connections don't count). */
  activeAt: number;
  /** The room has been warned that it will close at this time. */
  closesAt: number | null;
  /** Removed by the host; can't come back unless invited. */
  removed: string[];
  chat: ChatMessage[];
  /** Video call link for the room. */
  call?: { url: string; by: string } | null;
  /** What each bot is thinking (server only). */
  bots: BotSeat[];
  botSkill: number;
  /** Strength picked by a player; null lets it follow their results. */
  botLevel?: BotLevel | null;
  // Not persisted:
  recorder: Recorder | null;
  timer: NodeJS.Timeout | null;
  botTimer: NodeJS.Timeout | null;
  graceTimers: Map<string, NodeJS.Timeout>;
}

export class RoomError extends Error {}
/** The player is in the middle of another game; says which, so the app can offer to leave it. */
export class BusyError extends RoomError {
  constructor(readonly busy: { code: string; gameId: string }) {
    super(`You’re still in a game (room ${busy.code}). Leave it first.`);
  }
}

const MAX_SPECTATORS = 20;
const SNAPSHOT_TTL = 6 * 3600;
const LOBBY_GRACE_MS = 30_000;
const EMPTY_ROOM_MS = 5 * 60_000;
/** Before we know anything about a player: friendly, not silly. */
const DEFAULT_SKILL = 0.32;
/** Only this game's gear is worth sending. */
function visibleCosmetics(c: Cosmetics | undefined, gameId: string): { cosmetics?: Cosmetics } {
  if (!c || !Object.keys(c).length) return {};
  const { gear, ...rest } = c;
  return { cosmetics: gear?.[gameId] ? { ...rest, gear: { [gameId]: gear[gameId]! } } : rest };
}
const people = (r: Room) => [...r.members.values()].filter((m) => !m.bot);

export class RoomManager {
  private rooms = new Map<string, Room>();
  private userRoom = new Map<string, string>();
  private persistTimers = new Map<string, NodeJS.Timeout>();
  private emptyTimers = new Map<string, NodeJS.Timeout>();
  private rng = secureRng();
  private idleTimer: NodeJS.Timeout | null = null;
  /** Which questions and words each player has already had. */
  readonly seen: SeenMemory;

  constructor(
    private emit: Emit,
    private hooks: RoomHooks,
    private store: EphemeralStore,
    private opts: { graceMs: number; idleMs?: number; log?: { warn(o: object, m: string): void; error(o: object, m: string): void } },
  ) {
    this.seen = new SeenMemory(store, (err) => opts.log?.warn({ err }, 'could not load or save seen questions'));
    if (opts.idleMs) {
      this.idleTimer = setInterval(() => this.closeIdle(), Math.min(5000, opts.idleMs / 10));
      this.idleTimer.unref();
    }
  }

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
      stake: r.stake,
      players: [...r.members.values()].filter((m) => !m.spectator).length,
      maxPlayers: this.mod(r).meta.maxPlayers,
      host: r.members.get(r.hostId)?.user.displayName ?? null,
      hostOnline: r.members.get(r.hostId)?.connected ?? false,
    };
  }

  listPublic() {
    return [...this.rooms.values()]
      .filter((r) => !r.isPrivate && !r.matched && r.status === 'lobby' && !r.starting)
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
      activeAt: Date.now(),
      closesAt: null,
      removed: [],
      recorder: null,
      chat: [],
      bots: [],
      botSkill: DEFAULT_SKILL,
      timer: null,
      botTimer: null,
      graceTimers: new Map(),
    };
    this.rooms.set(code, room);
    this.addMember(room, user);
    this.hooks.onRoomCreated?.(code, gameId, user.id, isPrivate);
    this.changed(room);
    return code;
  }

  /** Two (or as few as the game allows) strangers, straight into a game. */
  async createMatched(users: Member['user'][], gameId: string): Promise<string> {
    const code = this.create(users[0]!, gameId, false);
    this.rooms.get(code)!.matched = true;
    for (const u of users.slice(1)) await this.join(u, code);
    await this.seen.load(gameId, users.map((u) => u.id));
    this.forceStart(code);
    return code;
  }

  /** A seat at the fullest open table for this game that isn't playing for coins, or a new table. */
  async joinLobby(user: Member['user'], gameId: string): Promise<{ code: string; created: boolean }> {
    const mod = getGame(gameId);
    if (!mod) throw new RoomError('That game isn’t available yet');
    if (mod.meta.privateOnly) throw new RoomError(`${mod.meta.name} is for friends only. Create a private room and share the code.`);
    const here = this.rooms.get(this.userRoom.get(user.id) ?? '');
    if (here && here.gameId === gameId && here.status === 'lobby' && !here.isPrivate && !here.matched) return { code: here.code, created: false };
    this.assertNotPlaying(user.id);
    const open = this.listPublic().filter((r) => r.gameId === gameId && r.hostOnline && r.stake === 0).sort((a, b) => b.players - a.players);
    for (const r of open) {
      try {
        await this.join(user, r.code);
        return { code: r.code, created: false };
      } catch {
        // Blocked, filled up or closed in the meantime: try the next one.
      }
    }
    return { code: this.create(user, gameId, false), created: true };
  }

  /** Host opens the room to anyone, or closes it to people with the code. */
  setPrivacy(userId: string, isPrivate: boolean) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status !== 'lobby' || room.starting) throw new RoomError('Change this in the lobby, between games');
    if (!isPrivate && this.mod(room).meta.privateOnly) throw new RoomError(`${this.mod(room).meta.name} is always private`);
    if (room.isPrivate === isPrivate && !room.matched) return;
    room.isPrivate = isPrivate;
    room.matched = false;
    if (!isPrivate && room.call) room.call = null;
    this.systemChat(room, isPrivate ? 'This room is now private. Only people with the code can join.' : 'This room is now public. Anyone can join.');
    this.changed(room);
  }

  /** A private table with just this player and bots, started straight away. */
  async createWithBots(user: Member['user'], gameId: string, level?: BotLevel): Promise<string> {
    const [skill] = await Promise.all([this.hooks.botSkill?.([user.id], gameId).catch(() => DEFAULT_SKILL), this.seen.load(gameId, [user.id])]);
    const code = this.create(user, gameId, true);
    const room = this.rooms.get(code)!;
    if (skill !== undefined) room.botSkill = skill;
    room.botLevel = level ?? null;
    const size = Math.min(botTableSize(gameId, this.mod(room).meta.minPlayers), this.mod(room).meta.maxPlayers);
    while (room.members.size < size) this.seatBot(room);
    this.begin(room);
    return code;
  }

  /** Host adds a bot to the lobby. */
  addBot(userId: string, level?: BotLevel) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status !== 'lobby') throw new RoomError('Add bots in the lobby');
    if (room.stake > 0) throw new RoomError('Bots don’t play for coins — set the stake to zero first');
    const players = [...room.members.values()].filter((m) => !m.spectator).length;
    if (players >= this.mod(room).meta.maxPlayers) throw new RoomError('This room is full');
    if ([...room.members.values()].filter((m) => m.bot).length >= BOT_PERSONAS.length) throw new RoomError('That’s every bot we have!');
    if (level) room.botLevel = level;
    const m = this.seatBot(room);
    this.refreshSkill(room);
    this.systemChat(room, `${m.user.displayName} (bot) joined`);
    this.changed(room);
  }

  /** Host picks how strong the bots are. */
  setBotLevel(userId: string, level: BotLevel) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status !== 'lobby') throw new RoomError('Change this in the lobby, between games');
    room.botLevel = level;
    this.changed(room);
  }

  /** Bots' recent answers, per game and set of people, so they don't play the same game twice. Lost on restart. */
  private botPast = new Map<string, BotPast>();
  private pastFor(room: Room): BotPast {
    const key = `${room.gameId}:${people(room).map((m) => m.user.id).sort().join()}`;
    const past = this.botPast.get(key) ?? {};
    this.botPast.delete(key);
    this.botPast.set(key, past);
    if (this.botPast.size > 500) this.botPast.delete(this.botPast.keys().next().value!);
    return past;
  }

  private seatBot(room: Room): Member {
    const used = new Set([...room.members.values()].map((m) => m.user.displayName));
    const persona = this.rng.pick(BOT_PERSONAS.filter((p) => !used.has(p.name)));
    const id = `bot:${randomUUID()}`;
    this.addMember(room, { id, username: persona.name.toLowerCase().replace(/ /g, ''), displayName: persona.name, avatar: persona.avatar, isGuest: false }, false, true);
    return room.members.get(id)!;
  }

  /** Look up how strong bots should be for whoever is in the room. */
  private refreshSkill(room: Room) {
    if (![...room.members.values()].some((m) => m.bot)) return;
    this.hooks.botSkill?.(people(room).map((m) => m.user.id), room.gameId).then((s) => (room.botSkill = s)).catch(() => undefined);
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
    if (pre.removed.includes(user.id)) throw new RoomError('The host removed you from this room');
    if (await this.hooks.isBlocked(user.id, people(pre).map((m) => m.user.id))) throw new RoomError('You can’t join this room');
    // Re-read after the await: the room may have changed or closed meanwhile.
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('That room just closed');
    if (room.members.has(user.id)) return;
    this.ensureFree(user.id);
    // A person takes a bot's chair.
    if (room.status === 'lobby') {
      const bot = [...room.members.values()].reverse().find((m) => m.bot);
      if (bot && [...room.members.values()].filter((m) => !m.spectator).length >= this.mod(room).meta.maxPlayers) room.members.delete(bot.user.id);
    }
    const players = [...room.members.values()].filter((m) => !m.spectator).length;
    const asSpectator = room.status !== 'lobby' || players >= this.mod(room).meta.maxPlayers;
    if (asSpectator && [...room.members.values()].filter((m) => m.spectator).length >= MAX_SPECTATORS) throw new RoomError('This room is full');
    if (asSpectator && room.status === 'lobby') throw new RoomError('This room is full');
    this.addMember(room, user, asSpectator);
    room.activeAt = Date.now();
    room.closesAt = null;
    this.systemChat(room, `${room.members.get(user.id)!.user.displayName} joined${asSpectator ? ' to watch' : ''}`);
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
    if (people(room).length === 0) return this.close(room, 'Everyone left');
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

  /** A person did something: the room stays open, and any “closing soon” notice goes away. */
  touch(userId: string) {
    const room = this.rooms.get(this.userRoom.get(userId) ?? '');
    if (!room) return;
    room.activeAt = Date.now();
    if (room.closesAt) {
      room.closesAt = null;
      this.changed(room);
    }
  }

  /** Warn rooms where nothing is happening, a minute ahead, then close them. */
  private closeIdle() {
    const idle = this.opts.idleMs!;
    const now = Date.now();
    for (const room of [...this.rooms.values()]) {
      const ends = room.activeAt + idle;
      if (now >= ends) this.close(room, `Nothing happened there for ${idle >= 90_000 ? `${Math.round(idle / 60_000)} minutes` : 'a while'}`);
      else if (!room.closesAt && now >= ends - Math.min(60_000, idle / 2)) {
        room.closesAt = ends;
        this.changed(room);
      }
    }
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
    // Bots step aside for a smaller game.
    for (const b of [...room.members.values()].filter((m) => m.bot).reverse()) if ([...room.members.values()].filter((m) => !m.spectator).length > mod.meta.maxPlayers) room.members.delete(b.user.id);
    const players = [...room.members.values()].filter((m) => !m.spectator).length;
    if (players > mod.meta.maxPlayers) throw new RoomError(`${mod.meta.name} allows at most ${mod.meta.maxPlayers} players`);
    room.gameId = gameId;
    void this.seen.load(gameId, people(room).map((m) => m.user.id));
    room.config = mod.defaultConfig;
    if (mod.meta.privateOnly) {
      room.isPrivate = true;
      room.matched = false;
    }
    this.refreshSkill(room);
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
    if (target.bot) {
      room.members.delete(playerId);
      this.systemChat(room, `${target.user.displayName} (bot) left`);
      this.changed(room);
      return;
    }
    room.removed = [...room.removed.filter((x) => x !== playerId), playerId].slice(-100);
    this.emit(playerId, 'room:kicked', { reason: 'The host removed you from the room' });
    this.leave(playerId, 'kicked');
  }

  /** The host invited someone they removed earlier. */
  allowBack(hostId: string, userId: string) {
    const room = this.rooms.get(this.userRoom.get(hostId) ?? '');
    if (room?.hostId === hostId) room.removed = room.removed.filter((x) => x !== userId);
  }

  transferHost(userId: string, playerId: string) {
    const { room } = this.ctx(userId);
    this.assertHost(room, userId);
    const target = room.members.get(playerId);
    if (!target || target.bot) throw new RoomError('Pick a person to be host');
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
    if ([...room.members.values()].some((m) => m.bot)) throw new RoomError('Bots don’t play for coins — remove them or set the stake to zero');
    if (!this.hooks.holdStakes) throw new RoomError('Coin games aren’t available right now');
    const max = this.mod(room).meta.maxPlayers;
    const players = [...room.members.values()].filter((m) => !m.spectator).sort((a, b) => a.joinedAt - b.joinedAt).slice(0, max);
    const ids = players.map((m) => m.user.id);
    const roundKey = `${room.isPrivate ? '' : PUBLIC_ROUND}${room.code}:${Date.now().toString(36)}:${randomBytes(4).toString('hex')}`;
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

  /** Host sets how many coins everyone plays for (registered host). */
  setStake(userId: string, amount: number) {
    const { room, member } = this.ctx(userId);
    this.assertHost(room, userId);
    if (room.status !== 'lobby') throw new RoomError('Change the stake in the lobby');
    if (room.starting) throw new RoomError('Starting…');
    if (amount > 0 && member.user.isGuest) throw new RoomError('Create a free account to play for coins');
    if (amount > 0 && [...room.members.values()].some((m) => m.bot)) throw new RoomError('Bots don’t play for coins — remove them first');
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
    const { displayName, ...rest } = patch;
    Object.assign(m.user, rest);
    if (displayName !== undefined && displayName !== (m.ownName ?? m.user.displayName)) {
      m.ownName = displayName;
      m.user.displayName = nameAmong(displayName, [...room.members.values()].filter((x) => x !== m).map((x) => x.user.displayName));
    }
    this.changed(room);
  }

  /** Share (or take down) a video call link with the room. */
  setCall(userId: string, raw: string | null) {
    const { room, member } = this.ctx(userId);
    if (!room.isPrivate) throw new RoomError('Video calls are for private rooms with people you know');
    if (raw === null) {
      if (!room.call) return;
      if (room.call.by !== userId && room.hostId !== userId) throw new RoomError('Only the host or whoever added the call can remove it');
      room.call = null;
      this.systemChat(room, `${member.user.displayName} removed the video call`);
    } else {
      const url = callUrl(raw);
      if (!url) throw new RoomError('That doesn’t look like a Google Meet or Zoom link');
      room.call = { url, by: userId };
      this.systemChat(room, `${member.user.displayName} started a video call. Tap “Join call” at the top.`);
    }
    this.changed(room);
  }

  /** Floating emoji reactions; rate-limited per member, not stored. */
  react(userId: string, emoji: string) {
    const { room, member } = this.ctx(userId);
    const now = Date.now();
    if (now - member.lastReactAt < 400) throw new RoomError('Easy there!');
    member.lastReactAt = now;
    const p = { from: userId, emoji, id: randomUUID() };
    for (const m of people(room)) this.emit(m.user.id, 'room:reaction', p);
    // Bots join in now and then.
    if (this.rng.next() < 0.45) this.botReact(room, emoji);
  }

  private botReact(room: Room, to: string | null) {
    const bots = [...room.members.values()].filter((m) => m.bot && !m.spectator);
    if (!bots.length) return;
    const from = this.rng.pick(bots).user.id;
    const emoji = to && this.rng.next() < 0.4 ? to : this.rng.pick(REACTIONS);
    setTimeout(() => {
      const r = this.rooms.get(room.code);
      if (r?.members.has(from)) for (const m of people(r)) this.emit(m.user.id, 'room:reaction', { from, emoji, id: randomUUID() });
    }, 900 + this.rng.next() * 2400).unref();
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

  rematch(userId: string, vote: boolean, decline = false) {
    const { room, member } = this.ctx(userId);
    if (room.status !== 'finished') throw new RoomError('Rematch is available when the game ends');
    if (member.spectator) throw new RoomError('Spectators join the next game automatically');
    if (vote) room.rematchVotes.add(userId);
    else room.rematchVotes.delete(userId);
    room.rematchDeclined = [...(room.rematchDeclined ?? []).filter((x) => x !== userId), ...(decline && !vote ? [userId] : [])];
    if (!this.maybeAutoRematch(room)) this.changed(room);
  }

  chat(userId: string, text: string) {
    const { room, member } = this.ctx(userId);
    const now = Date.now();
    if (now - member.lastChatAt < 700) throw new RoomError('You’re sending messages too quickly');
    member.lastChatAt = now;
    // Eight lines in ten seconds, or the same line four times in thirty, is a flood.
    const said = [...(member.said ?? []).filter((m) => now - m.at < 30_000), { at: now, text: text.trim().toLowerCase() }];
    member.said = said;
    if (said.filter((m) => now - m.at < 10_000).length >= 8 || said.filter((m) => m.text === said.at(-1)!.text).length >= 4) {
      member.said = [];
      this.hooks.onSpam?.(userId).catch((e: Error) => this.opts.log?.error({ err: e.message }, 'chat mute failed'));
      throw new RoomError('Easy there! Chat is paused for you for a few minutes');
    }
    const msg: ChatMessage = { id: randomUUID(), from: userId, name: member.user.displayName, text: maskProfanity(text.slice(0, 200)), at: now };
    room.chat.push(msg);
    if (room.chat.length > 50) room.chat.shift();
    for (const p of people(room)) this.emit(p.user.id, 'room:chat', msg);
  }

  /** The last things one person said in a room, copied into a report about them. */
  saidBy(code: string, userId: string): string[] {
    return (this.rooms.get(code)?.chat ?? []).filter((m) => m.from === userId).slice(-10).map((m) => m.text);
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
      ...(room.matched ? { matched: true } : {}),
      ...(room.botLevel ? { botLevel: room.botLevel } : {}),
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
          ...(m.bot ? { isBot: true } : {}),
          ready: m.ready,
          connected: m.connected,
          team: m.team,
          spectator: m.spectator || m.forfeited,
          ...visibleCosmetics(m.user.cosmetics, room.gameId),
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
      ...(room.rematchDeclined?.length ? { rematchDeclined: room.rematchDeclined } : {}),
      matchId: room.matchId,
      ...(room.closesAt ? { closesAt: room.closesAt } : {}),
      ...(room.call ? { call: room.call } : {}),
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
        const d = JSON.parse(raw) as Omit<Room, 'members' | 'rematchVotes' | 'seenActions' | 'timer' | 'botTimer' | 'graceTimers' | 'recorder'> & {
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
          activeAt: d.activeAt ?? Date.now(),
          closesAt: d.closesAt ?? null,
          members: new Map(d.members.map(([id, m]) => [id, { ...m, bot: !!m.bot, connected: !!m.bot }])),
          bots: d.bots ?? [],
          botSkill: d.botSkill ?? DEFAULT_SKILL,
          botTimer: null,
          removed: d.removed ?? [],
          recorder: null,
          rematchVotes: new Set(d.rematchVotes),
          seenActions: new Map(d.seenActions),
          timer: null,
          graceTimers: new Map(),
        };
        this.rooms.set(room.code, room);
        const moved: string[] = [];
        for (const { user: { id } } of people(room)) {
          // Joined a different room here while the previous instance was handing over.
          if (this.userRoom.has(id)) {
            moved.push(id);
            continue;
          }
          this.userRoom.set(id, room.code);
          void this.seen.load(room.gameId, [id]);
          room.graceTimers.set(id, setTimeout(() => this.leave(id, 'timeout'), this.opts.graceMs));
        }
        for (const id of moved) {
          this.forfeit(room, id);
          room.members.delete(id);
          if (room.hostId === id) this.pickNewHost(room);
        }
        if (people(room).length === 0) {
          this.close(room, 'Everyone left');
          continue;
        }
        this.scheduleTick(room);
        this.driveBots(room);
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
    if (this.idleTimer) clearInterval(this.idleTimer);
    for (const room of this.rooms.values()) {
      if (room.timer) clearTimeout(room.timer);
      if (room.botTimer) clearTimeout(room.botTimer);
      for (const t of room.graceTimers.values()) clearTimeout(t);
    }
    for (const t of [...this.persistTimers.values(), ...this.emptyTimers.values()]) clearTimeout(t);
  }

  /** Flush pending snapshot writes immediately (graceful shutdown). */
  async flush() {
    const codes = [...this.persistTimers.keys()];
    for (const t of this.persistTimers.values()) clearTimeout(t);
    this.persistTimers.clear();
    await Promise.all([...codes.map((c) => this.persistNow(c)), this.seen.flush()]);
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
    return { rng: this.rng, now: Date.now(), hostId: room.hostId, services: { isWord }, seen: this.seen.for(room.gameId, people(room).filter((m) => !m.spectator).map((m) => m.user.id)) };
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

  assertNotPlaying(userId: string) {
    const code = this.inActiveGame(userId);
    if (code) throw new BusyError({ code, gameId: this.rooms.get(code)!.gameId });
  }

  private ensureFree(userId: string) {
    this.assertNotPlaying(userId);
    if (this.userRoom.has(userId)) this.leave(userId);
  }

  private addMember(room: Room, user: Member['user'], spectator = false, bot = false) {
    room.members.set(user.id, {
      // A copy: the name may get a number here.
      user: { ...user, displayName: nameAmong(user.displayName, [...room.members.values()].map((x) => x.user.displayName)) },
      bot,
      ready: bot,
      connected: true,
      team: null,
      spectator,
      forfeited: false,
      ownName: user.displayName,
      joinedAt: Date.now(),
      lastChatAt: 0,
      lastReactAt: 0,
    });
    if (!bot) {
      this.userRoom.set(user.id, room.code);
      void this.seen.load(room.gameId, [user.id]);
    }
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
    for (const m of room.members.values()) m.ready = m.bot;
  }

  private pickNewHost(room: Room) {
    const next = people(room).sort((a, b) => Number(b.connected) - Number(a.connected) || Number(a.spectator) - Number(b.spectator) || a.joinedAt - b.joinedAt)[0];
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
    const all = [...room.members.values()].sort((a, b) => Number(a.bot) - Number(b.bot) || a.joinedAt - b.joinedAt);
    const players = all.slice(0, mod.meta.maxPlayers);
    for (const m of all.slice(mod.meta.maxPlayers)) m.spectator = true;
    this.assignTeams(room);
    const refs: PlayerRef[] = players.map((m) => ({ id: m.user.id, name: m.user.displayName, ...(m.team !== null ? { team: m.team } : {}), ...(m.bot ? { bot: true } : {}) }));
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
    room.rematchDeclined = [];
    room.seenActions.clear();
    room.startedAt = Date.now();
    room.recorder = hasReplay(room.gameId) ? new Recorder() : null;
    room.bots = players.filter((m) => m.bot).map((m) => newSeat(m.user.id, Math.min(0.97, Math.max(0.03, room.botLevel ? LEVEL_SKILL[room.botLevel] + (this.rng.next() - 0.5) * 0.05 : room.botSkill + (this.rng.next() - 0.5) * 0.1))));
    this.unready(room);
    this.afterGameChange(room);
    this.banter(room, 'hello');
  }

  private resetToLobby(room: Room) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    this.stopBots(room);
    room.status = 'lobby';
    room.state = null;
    room.outcome = null;
    room.matchId = null;
    room.participants = [];
    room.rematchVotes.clear();
    room.rematchDeclined = [];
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
    const bots = [...room.members.values()].filter((m) => m.bot && !m.spectator).length;
    const voters = people(room).filter((m) => m.connected && !m.spectator && room.participants.includes(m.user.id));
    const mod = this.mod(room);
    if (!voters.length || voters.length + bots < mod.meta.minPlayers || !voters.every((m) => room.rematchVotes.has(m.user.id))) return false;
    if (room.stake > 0) {
      if (room.starting) return true;
      this.holdAndBegin(room).catch((e: Error) => {
        room.rematchVotes.clear();
    room.rematchDeclined = [];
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
    if (room.recorder && room.state) room.recorder.add(mod.activePlayers(room.state), mod.view(room.state, null));
    if (outcome && room.status === 'playing') this.finish(room, outcome);
    else this.scheduleTick(room);
    this.driveBots(room);
    if (broadcast) this.changed(room);
  }

  private finish(room: Room, outcome: GameOutcome) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    room.status = 'finished';
    room.outcome = outcome;
    const bots = room.bots.map((b) => ({ id: b.id, name: room.members.get(b.id)?.user.displayName ?? 'Bot' }));
    const isBot = new Set(bots.map((b) => b.id));
    const humans = room.participants.filter((id) => !isBot.has(id));
    const players = humans
      .map((id) => room.members.get(id)?.user ?? null)
      .filter((u): u is Member['user'] => !!u);
    // Include players who already left so their losses still count.
    const known = new Set(players.map((p) => p.id));
    const missing = humans.filter((id) => !known.has(id));
    const stateNames = (room.state as { names?: Record<string, string> } | null)?.names ?? {};
    const rec: MatchRecord = {
      room: { code: room.code, gameId: room.gameId, config: room.config, startedAt: room.startedAt ?? Date.now() },
      players: [
        ...players.map((u) => ({ id: u.id, displayName: u.displayName, isGuest: u.isGuest })),
        ...missing.map((id) => ({ id, displayName: stateNames[id] ?? 'Player', isGuest: false })),
      ],
      outcome,
      ...(bots.length ? { bots } : {}),
      ...(room.recorder
        ? {
            replay: {
              frames: room.recorder.frames,
              seats: room.participants.map((id) => {
                const m = room.members.get(id);
                return { id, team: m?.team ?? null, ...(m && isBot.has(id) ? { bot: { name: m.user.displayName, avatar: m.user.avatar } } : {}) };
              }),
            },
          }
        : {}),
      stake: room.roundKey ? { amount: room.stake, roundKey: room.roundKey } : null,
    };
    room.roundKey = null;
    room.recorder = null;
    this.banter(room, 'end');
    const code = room.code;
    const startedAt = room.startedAt;
    this.hooks
      .recordMatch(rec)
      .then((matchId) => {
        const r = this.rooms.get(code);
        // The next game's bots take this result into account.
        if (r) this.refreshSkill(r);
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

  // ── Bots ──────────────────────────────────────────────────────────────────

  private stopBots(room: Room) {
    if (room.botTimer) clearTimeout(room.botTimer);
    room.botTimer = null;
    room.bots = [];
  }

  /** Let each bot look at its own (redacted) view, then sleep until the next one wants to move. */
  private driveBots(room: Room) {
    if (room.botTimer) clearTimeout(room.botTimer);
    room.botTimer = null;
    const brain = BOT_BRAINS[room.gameId];
    if (!room.bots.length || room.status !== 'playing' || !room.state || !brain) return;
    const mod = this.mod(room);
    const now = Date.now();
    const past = this.pastFor(room);
    const words = { ...botWords, fresh: dealer(this.gameCtx(room)) };
    for (const seat of room.bots) {
      try {
        consult(seat, brain, mod.view(room.state, seat.id), now, this.rng, words, past);
      } catch (e) {
        // A confused bot sits still; the game's own turn timer keeps things moving.
        seat.due = null;
        this.opts.log?.error({ err: (e as Error).message, game: room.gameId }, 'bot failed to think');
      }
    }
    const due = room.bots.flatMap((b) => (b.due === null ? [] : [b.due]));
    if (due.length) room.botTimer = setTimeout(() => this.runBots(room.code), Math.max(0, Math.min(...due) - now));
  }

  private runBots(code: string) {
    const room = this.rooms.get(code);
    if (!room || room.status !== 'playing' || !room.state) return;
    const mod = this.mod(room);
    const seat = room.bots.filter((b) => b.due !== null && b.due <= Date.now() + 5).sort((a, b) => a.due! - b.due!)[0];
    if (!seat) return this.driveBots(room);
    let applied = false;
    let steering = false;
    const { say } = fire(seat, (raw) => {
      try {
        const action = mod.parseAction(raw);
        room.state = mod.apply(room.state, seat.id, action, this.gameCtx(room));
        steering = !!mod.meta.realtime && (action as { type?: string }).type === 'input';
        return (applied = true);
      } catch (e) {
        if (!(e instanceof GameError)) this.opts.log?.error({ err: (e as Error).message, game: room.gameId }, 'bot move failed');
        return false;
      }
    });
    if (applied) this.afterGameChange(room, !steering);
    else this.driveBots(room);
    if (say) this.botSay(room, seat.id, say);
  }

  private botSay(room: Room, id: string, text: string) {
    const m = room.members.get(id);
    if (!m) return;
    const msg: ChatMessage = { id: randomUUID(), from: id, name: m.user.displayName, text, at: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > 50) room.chat.shift();
    for (const p of people(room)) this.emit(p.user.id, 'room:chat', msg);
  }

  /** One bot says one short line at the start or end of a game. */
  private banter(room: Room, when: 'hello' | 'end') {
    const seat = room.bots[0];
    const persona = BOT_PERSONAS.find((p) => p.name === (seat && room.members.get(seat.id)?.user.displayName));
    if (!seat || !persona) return;
    const o = room.outcome;
    const line = when === 'hello' ? persona.hello : !o || o.solo || o.draw ? persona.draw : o.winners.includes(seat.id) ? persona.win : persona.lose;
    const { startedAt, code } = room;
    setTimeout(() => {
      const r = this.rooms.get(code);
      if (r && r.startedAt === startedAt) this.botSay(r, seat.id, this.rng.pick(line));
    }, 1200).unref();
  }

  private systemChat(room: Room, text: string) {
    const msg: ChatMessage = { id: randomUUID(), from: 'system', name: 'RECESS', text, at: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > 50) room.chat.shift();
    for (const p of people(room)) this.emit(p.user.id, 'room:chat', msg);
  }

  /** Every mutation ends here: bump version, broadcast per-viewer snapshots, persist. */
  private changed(room: Room) {
    if (!this.rooms.has(room.code)) return;
    room.version++;
    for (const { user: { id } } of people(room)) {
      const snap = this.snapshot(room.code, id);
      if (snap) this.emit(id, 'room:state', snap);
    }
    this.persistSoon(room.code);
  }

  private scheduleEmptyCheck(room: Room) {
    if (people(room).some((m) => m.connected)) return;
    clearTimeout(this.emptyTimers.get(room.code));
    this.emptyTimers.set(
      room.code,
      setTimeout(() => {
        const r = this.rooms.get(room.code);
        if (r && !people(r).some((m) => m.connected)) this.close(r, 'Room expired');
      }, Math.max(EMPTY_ROOM_MS, this.opts.graceMs + 1000)),
    );
  }

  private close(room: Room, reason: string) {
    if (room.timer) clearTimeout(room.timer);
    this.stopBots(room);
    if (room.status === 'playing' && room.roundKey) {
      const key = room.roundKey;
      room.roundKey = null;
      this.hooks.refundStakes?.(key).catch((e: Error) => this.opts.log?.error({ err: e.message, key }, 'stake refund failed'));
    }
    for (const t of room.graceTimers.values()) clearTimeout(t);
    for (const { user: { id } } of people(room)) {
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
    const { timer: _t, botTimer: _b, graceTimers: _g, recorder: _r, ...rest } = r;
    const data = { ...rest, members: [...r.members], rematchVotes: [...r.rematchVotes], seenActions: [...r.seenActions] };
    try {
      await this.store.set(`room:${code}`, JSON.stringify(data), SNAPSHOT_TTL);
    } catch (e) {
      this.opts.log?.warn({ err: (e as Error).message, code }, 'snapshot persist failed');
    }
  }
}
