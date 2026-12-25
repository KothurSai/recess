import { z } from 'zod';
import { BOT_LEVELS, type BotLevel } from './bots/types.js';
import type { GameOutcome } from './engine.js';
import type { Cosmetics, MatchReward } from './economy.js';

/** Sent when a room can't be opened yet because a new server version is taking over; clients retry. */
export const SERVER_RESTARTING = 'RECESS is updating — reconnecting you in a moment';

/** Quick reactions players can float over the board. */
export const REACTIONS = ['😂', '🔥', '👏', '😱', '😭', '🤯', '👀', '🎉'] as const;

/** Room codes: 6 chars from an unambiguous alphabet (no 0/O/1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]{6}$`), 'Room codes are 6 letters/numbers');

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  level: number;
  isGuest: boolean;
}

export interface RoomPlayer {
  id: string;
  username: string;
  displayName: string;
  avatar: string;
  isGuest: boolean;
  /** A RECESS bot, always labelled as one. */
  isBot?: boolean;
  ready: boolean;
  connected: boolean;
  team: 0 | 1 | null;
  /** Spectators joined after the game started (they watch until the next game). */
  spectator: boolean;
  /** Equipped shop cosmetics (frame, name colour, dice, card back, celebration). */
  cosmetics?: Cosmetics;
}

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface RoomSnapshot {
  code: string;
  gameId: string;
  hostId: string;
  isPrivate: boolean;
  /** Two strangers paired by “Find an opponent”: never listed as a lobby. */
  matched?: boolean;
  /** How strong the bots in this room are, as chosen by a player. */
  botLevel?: BotLevel;
  /** Coins each player puts in (0 = not playing for coins). */
  stake: number;
  /** Stakes are being collected; the game starts in a moment. */
  starting?: boolean;
  status: RoomStatus;
  config: unknown;
  players: RoomPlayer[];
  maxPlayers: number;
  /** Monotonic version; clients drop out-of-order updates. */
  version: number;
  /** Redacted game view for the receiving player. */
  game: unknown | null;
  activePlayers: string[];
  deadline: number | null;
  serverNow: number;
  outcome: GameOutcome | null;
  rematchVotes: string[];
  /** Players who said no to a rematch. */
  rematchDeclined?: string[];
  matchId: string | null;
  /** Set when nobody has done anything for a while: the room closes then unless someone does. */
  closesAt?: number;
  /** Video call for this room (Meet, Zoom…), pasted in by a player. Private rooms only. */
  call?: { url: string; by: string } | null;
}

const CALL_HOSTS = ['meet.google.com', 'zoom.us', 'teams.microsoft.com', 'teams.live.com', 'whereby.com', 'meet.jit.si'];
/** A video call link we're willing to show to a room, tidied up; null for anything else. */
export function callUrl(raw: string): string | null {
  // Host, then a path of plain URL characters. No user:password@, ports, spaces or quotes.
  const m = /^(?:https:\/\/)?([a-z0-9.-]+)(\/[\w\-./?=&%~+,#:]+)$/i.exec(raw.trim());
  if (!m) return null;
  const host = m[1]!.toLowerCase();
  if (!CALL_HOSTS.some((h) => host === h || (h === 'zoom.us' && host.endsWith('.zoom.us')))) return null;
  return m[2] === '/new' ? null : `https://${host}${m[2]}`;
}
/** Games that are better when you can see or hear each other. */
export const CALL_GAMES: ReadonlySet<string> = new Set(['truth-or-dare', 'dumb-charades', 'antakshari', 'would-you-rather', 'twenty-questions', 'chinese-whispers', 'tambola']);

/** One finished match, move by move, as someone watching would have seen it. */
export interface Replay {
  gameId: string;
  summary: string;
  endedAt: string;
  /** Who won, by seat id. */
  winners: string[];
  seats: { id: string; name: string; username: string | null; avatar: string; team: 0 | 1 | null; bot: boolean }[];
  /** `a`: whose turn it was; `v`: the board. */
  frames: { a: string[]; v: unknown }[];
  shareToken?: string | null;
}

export interface ChatMessage { id: string; from: string; name: string; text: string; at: number }

/** Client → server events with payload schemas (validated server-side). */
export const clientEvents = {
  'room:create': z.object({ gameId: z.string().max(40), isPrivate: z.boolean().default(true), config: z.unknown().optional() }),
  'room:join': z.object({ code: roomCodeSchema }),
  'room:leave': z.object({}).optional(),
  'room:ready': z.object({ ready: z.boolean() }),
  'room:stake': z.object({ amount: z.number().int().min(0).max(100) }),
  'room:react': z.object({ emoji: z.enum(REACTIONS) }),
  'room:config': z.object({ config: z.unknown() }),
  'room:game': z.object({ gameId: z.string().max(40) }),
  'room:team': z.object({ playerId: z.string().max(64), team: z.union([z.literal(0), z.literal(1)]) }),
  'room:kick': z.object({ playerId: z.string().max(64) }),
  'room:transfer-host': z.object({ playerId: z.string().max(64) }),
  'room:start': z.object({}).optional(),
  'room:lobby': z.object({}).optional(),
  /** `decline`: a clear no, shown to whoever asked. */
  'room:rematch': z.object({ vote: z.boolean(), decline: z.boolean().optional() }),
  'room:privacy': z.object({ isPrivate: z.boolean() }),
  /** Sit down at an open public table for this game, or open one. */
  'lobby:join': z.object({ gameId: z.string().max(40) }),
  'room:chat': z.object({ text: z.string().trim().min(1).max(200) }),
  'room:invite': z.object({ userId: z.string().max(64) }),
  'game:action': z.object({ actionId: z.string().min(8).max(64), action: z.unknown() }),
  'queue:join': z.object({ gameId: z.string().max(40) }),
  'queue:leave': z.object({}).optional(),
  /** Play a bot now (you still get a real opponent if one is waiting). */
  'bot:play': z.object({ gameId: z.string().max(40), level: z.enum(BOT_LEVELS).optional() }),
  'room:add-bot': z.object({ level: z.enum(BOT_LEVELS).optional() }).optional(),
  'room:bot-level': z.object({ level: z.enum(BOT_LEVELS) }),
  'room:sync': z.object({}).optional(),
  /** “We’re still here”: keeps a quiet room open. */
  'room:stay': z.object({}).optional(),
  'room:call': z.object({ url: z.string().trim().max(300).nullable() }),
} as const;

export type ClientEvent = keyof typeof clientEvents;
export type ClientPayload<E extends ClientEvent> = z.input<(typeof clientEvents)[E]>;

export type Ack<T = unknown> = { ok: true; data?: T } | { ok: false; error: string; /** You're still in a game: which one. */ busy?: { code: string; gameId: string } };

export interface QueueStatus {
  gameId: string;
  waiting: number;
  position: number;
  /** When the search began (server clock). */
  since: number;
  /** Nobody has turned up yet: offer a public lobby or a bot. */
  offerBot: boolean;
}

export interface ServerToClient {
  'room:state': (snap: RoomSnapshot) => void;
  'room:closed': (p: { reason: string }) => void;
  'room:chat': (m: ChatMessage) => void;
  'room:kicked': (p: { reason: string }) => void;
  'game:error': (p: { actionId?: string; error: string }) => void;
  'queue:status': (p: QueueStatus | null) => void;
  'queue:matched': (p: { code: string }) => void;
  'presence:update': (p: { userId: string; online: boolean; inGame?: string | null }) => void;
  'invite:received': (p: { from: PublicUser; code: string; gameId: string }) => void;
  'notify': (p: { kind: 'friend-request' | 'friend-accepted' | 'achievement' | 'level-up' | 'info'; title: string; body?: string }) => void;
  'match:reward': (r: MatchReward) => void;
  'room:reaction': (p: { from: string; emoji: string; id: string }) => void;
  'wallet:changed': (p: { balance: number }) => void;
}
