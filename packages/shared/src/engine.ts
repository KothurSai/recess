/**
 * RECESS shared game engine contract.
 *
 * Every game is a pure, deterministic state machine. The server owns the only
 * authoritative copy of a game's state and is the only place `init`, `apply`
 * and `tick` ever run for real matches. Clients receive `view(state, viewer)`,
 * which redacts hidden information (secret picks, charade prompts, etc.).
 *
 * Determinism: all randomness comes from the injected `Rng`, and all time
 * comes from `ctx.now`. That makes every game unit-testable and replayable.
 */

import type { Seen } from './deal.js';

export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
}

/** Mulberry32 seeded PRNG – used by tests and replays. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return rngFrom(next);
}

/** Build an Rng from any uniform [0,1) source (server uses crypto). */
export function rngFrom(next: () => number): Rng {
  const int = (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min;
  return {
    next,
    int,
    pick: <T>(items: readonly T[]): T => {
      if (items.length === 0) throw new Error('pick from empty list');
      return items[int(0, items.length - 1)] as T;
    },
    shuffle: <T>(items: readonly T[]): T[] => {
      const out = items.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j] as T, out[i] as T];
      }
      return out;
    },
  };
}

export interface PlayerRef {
  id: string;
  name: string;
  /** Team index for team games (0-based); assigned by the lobby. */
  team?: number;
  /** Played by RECESS rather than a person. */
  bot?: boolean;
}

export interface GameServices {
  /** Dictionary lookup for word games (server injects a full English word list). */
  isWord?(word: string): boolean;
}

export interface GameContext {
  rng: Rng;
  /** Epoch ms supplied by the server clock. */
  now: number;
  /** Current room host (some games give the host referee powers). */
  hostId?: string;
  services?: GameServices;
  /** What these players have been given before, so questions and words don't come round again (see deal.ts). */
  seen?: Seen;
}

/** Thrown for any rejected player action. Message is safe to show players. */
export class GameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameError';
  }
}

export function assertGame(cond: unknown, message: string): asserts cond {
  if (!cond) throw new GameError(message);
}

export interface GameOutcome {
  /** Player ids that won. Empty + draw=true means a draw. */
  winners: string[];
  draw: boolean;
  /** Final score per player id (game-specific meaning). */
  scores: Record<string, number>;
  /** Short human summary for result screens and match history. */
  summary: string;
  /** Optional per-player stats that feed achievements (e.g. runs, sixes). */
  stats?: Record<string, Record<string, number>>;
  /** Single-player practice run: recorded as a personal best, never as a win, loss or draw. */
  solo?: boolean;
}

export type GameCategory = 'paper' | 'playground' | 'party' | 'board' | 'word';

export interface GameMeta {
  id: string;
  name: string;
  tagline: string;
  category: GameCategory;
  minPlayers: number;
  maxPlayers: number;
  /** Uses teams (lobby assigns players to team 0 / 1). */
  teams?: boolean;
  difficulty: 'easy' | 'medium' | 'hard';
  avgMinutes: number;
  rules: string[];
  /** Only playable in private rooms (no public rooms or matchmaking), e.g. Truth or Dare. */
  privateOnly?: boolean;
  /** Real-time arena game: the server ticks continuously and clients send held inputs. */
  realtime?: boolean;
  /** Accent hue used for the game's card illustration. */
  accent: 'red' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';
}

export interface GameModule<S, A, C> {
  meta: GameMeta;
  /** Zod-like parser for config coming from the lobby (host-controlled). */
  parseConfig(raw: unknown): C;
  defaultConfig: C;
  /** Parse an untrusted action payload. Throws GameError when malformed. */
  parseAction(raw: unknown): A;
  init(players: PlayerRef[], config: C, ctx: GameContext): S;
  /** Validate + apply. Must throw GameError for invalid actions and never mutate `state`. */
  apply(state: S, playerId: string, action: A, ctx: GameContext): S;
  /** Absolute epoch ms when `tick` must next run (timers), or null. */
  deadline(state: S): number | null;
  /** Advance timers. Called by the server at/after `deadline`. */
  tick?(state: S, ctx: GameContext): S;
  /** A player left permanently (forfeit / kicked). */
  removePlayer?(state: S, playerId: string, ctx: GameContext): S;
  /** Redacted per-player view. `viewer` may be null for spectators. */
  view(state: S, viewer: string | null): unknown;
  /** Player ids expected to act right now (for UI + idle detection). */
  activePlayers(state: S): string[];
  outcome(state: S): GameOutcome | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGameModule = GameModule<any, any, any>;

/** The two sides, named the same on every board and in every result. */
export const TEAM_NAMES = ['Team Chalk', 'Team Duster'] as const;

export const deepClone = <T>(v: T): T => structuredClone(v);

/** Normalise free text answers for comparison (case/space/diacritics insensitive). */
export function normalizeText(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
