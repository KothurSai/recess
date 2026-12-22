import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';
import { later, nextActive } from './turns.js';

/**
 * Ludo.
 * Board model: a 52-square shared track plus a 6-step home column per colour.
 * A token's progress p is: -1 in the yard, 0..50 on the shared track (relative to its
 * colour's start square), 51..55 in the home column, 56 = home.
 * Absolute track square = (START[colour] + p) % 52 for p ≤ 50.
 * Rules: roll a 6 to leave the yard; exact roll to reach home; landing on a single opposing
 * token (not on a safe square) captures it; two tokens of one colour on a square form a block
 * that can't be captured. A 6, a capture, or bringing a token home earns another roll.
 * Three sixes in a row ends the turn.
 */

export const LUDO_COLOURS = ['red', 'green', 'yellow', 'blue'] as const;
export type LudoColour = (typeof LUDO_COLOURS)[number];
export const LUDO_START: Record<LudoColour, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
/** Start squares and star squares are safe. */
export const LUDO_SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const HOME = 56;

const config = z.object({
  turnSeconds: z.number().int().min(0).max(60).default(20),
});
export type LudoConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [z.object({ type: z.literal('roll') }), z.object({ type: z.literal('move'), token: z.number().int().min(0).max(3) })]);
export type LudoAction = z.infer<typeof action>;

export interface LudoSeat { player: string; colour: LudoColour }
export interface LudoMove { player: string; colour: LudoColour; token: number; from: number; to: number; captured: { colour: LudoColour; token: number }[] }

export interface LudoState {
  cfg: LudoConfig;
  names: Record<string, string>;
  seats: LudoSeat[];
  tokens: Record<LudoColour, number[]>;
  turn: number;
  phase: 'roll' | 'move' | 'done';
  dice: number | null;
  sixes: number;
  legal: number[];
  last: LudoMove | null;
  lastRoll: { player: string; dice: number; passed: boolean } | null;
  finished: string[];
  left: string[];
  deadline: number | null;
}

export const absSquare = (colour: LudoColour, p: number) => (LUDO_START[colour] + p) % 52;

/** Which tokens can legally move with this roll. */
export function legalTokens(s: Pick<LudoState, 'tokens'>, colour: LudoColour, dice: number): number[] {
  return s.tokens[colour]
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => (p === -1 ? dice === 6 : p !== HOME && p + dice <= HOME))
    .map(({ i }) => i);
}

export const ludo: GameModule<LudoState, LudoAction, LudoConfig> = {
  meta: {
    id: 'ludo',
    name: 'Ludo',
    tagline: 'Roll a six to get out. Cut everyone.',
    category: 'board',
    minPlayers: 2,
    maxPlayers: 4,
    difficulty: 'medium',
    avgMinutes: 20,
    accent: 'red',
    rules: [
      'Roll a 6 to bring a token out of your yard onto your start square.',
      'Move tokens clockwise by the number rolled, then up your coloured home column.',
      'Land on a single opponent token to cut it and send it back to their yard. Stars and start squares are safe.',
      'Rolling a 6, cutting a token or getting one home earns another roll. Three sixes in a row ends your turn.',
      'Get all four tokens home first to win.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 4, 'Ludo needs 2–4 players');
    const order = ctx.rng.shuffle(players);
    // Two players sit opposite each other, like on a real board.
    const colours: LudoColour[] = order.length === 2 ? ['red', 'yellow'] : order.length === 3 ? ['red', 'green', 'yellow'] : [...LUDO_COLOURS];
    const seats = order.map((p, i) => ({ player: p.id, colour: colours[i]! }));
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      seats,
      tokens: { red: [-1, -1, -1, -1], green: [-1, -1, -1, -1], yellow: [-1, -1, -1, -1], blue: [-1, -1, -1, -1] },
      turn: 0,
      phase: 'roll',
      dice: null,
      sixes: 0,
      legal: [],
      last: null,
      lastRoll: null,
      finished: [],
      left: [],
      deadline: later(ctx.now, cfg.turnSeconds),
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase !== 'done', 'The game is over');
    assertGame(state.seats[state.turn]!.player === playerId, "It's not your turn");
    const s = structuredClone(state);
    if (act.type === 'roll') {
      assertGame(s.phase === 'roll', 'Pick a token to move first');
      return doRoll(s, ctx.rng.int(1, 6), ctx.now);
    }
    assertGame(s.phase === 'move', 'Roll the die first');
    assertGame(s.legal.includes(act.token), 'That token can’t move with this roll');
    return doMove(s, act.token, ctx.now);
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'roll') return doRoll(s, ctx.rng.int(1, 6), ctx.now);
    // Auto-move: prefer the most advanced token (simple, predictable).
    const colour = s.seats[s.turn]!.colour;
    const best = s.legal.slice().sort((a, b) => s.tokens[colour][b]! - s.tokens[colour][a]!)[0]!;
    return doMove(s, best, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    const seat = s.seats.find((x) => x.player === playerId);
    if (seat) s.tokens[seat.colour] = [-1, -1, -1, -1];
    const alive = s.seats.filter((x) => !s.left.includes(x.player) && !s.finished.includes(x.player));
    if (alive.length <= 1) {
      if (alive[0]) s.finished.push(alive[0].player);
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    if (s.seats[s.turn]!.player === playerId) return nextTurn(s, ctx.now);
    return s;
  },

  view: (s) => s,

  activePlayers: (s) => (s.phase === 'done' ? [] : [s.seats[s.turn]!.player]),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const winner = s.finished[0];
    const scores = Object.fromEntries(s.seats.map((x) => [x.player, s.tokens[x.colour].filter((p) => p === HOME).length]));
    if (!winner) return { winners: [], draw: true, scores, summary: 'No winner' };
    return { winners: [winner], draw: false, scores, summary: `${s.names[winner]} got all four tokens home` };
  },
};

function nextTurn(s: LudoState, now: number): LudoState {
  s.turn = nextActive(
    s.seats.map((x) => x.player),
    s.turn,
    (p) => s.left.includes(p) || s.finished.includes(p),
  );
  s.phase = 'roll';
  s.dice = null;
  s.sixes = 0;
  s.legal = [];
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function doRoll(s: LudoState, dice: number, now: number): LudoState {
  const seat = s.seats[s.turn]!;
  s.dice = dice;
  s.sixes = dice === 6 ? s.sixes + 1 : 0;
  if (s.sixes >= 3) {
    s.lastRoll = { player: seat.player, dice, passed: true };
    return nextTurn(s, now);
  }
  s.legal = legalTokens(s, seat.colour, dice);
  s.lastRoll = { player: seat.player, dice, passed: s.legal.length === 0 };
  if (s.legal.length === 0) return dice === 6 ? rollAgain(s, now) : nextTurn(s, now);
  if (s.legal.length === 1) return doMove(s, s.legal[0]!, now); // only one choice: move it
  s.phase = 'move';
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function rollAgain(s: LudoState, now: number): LudoState {
  s.phase = 'roll';
  s.legal = [];
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function doMove(s: LudoState, token: number, now: number): LudoState {
  const seat = s.seats[s.turn]!;
  const dice = s.dice!;
  const from = s.tokens[seat.colour][token]!;
  const to = from === -1 ? 0 : from + dice;
  s.tokens[seat.colour][token] = to;
  const captured: LudoMove['captured'] = [];
  if (to <= 50) {
    const sq = absSquare(seat.colour, to);
    if (!LUDO_SAFE.has(sq)) {
      for (const other of s.seats) {
        if (other.colour === seat.colour) continue;
        const here = s.tokens[other.colour].map((p, i) => ({ p, i })).filter(({ p }) => p >= 0 && p <= 50 && absSquare(other.colour, p) === sq);
        if (here.length === 1) {
          // Single token: cut it. Two or more form a block and are safe.
          s.tokens[other.colour][here[0]!.i] = -1;
          captured.push({ colour: other.colour, token: here[0]!.i });
        }
      }
    }
  }
  s.last = { player: seat.player, colour: seat.colour, token, from, to, captured };
  if (s.tokens[seat.colour].every((p) => p === HOME)) {
    s.finished.push(seat.player);
    // First to finish wins.
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  const bonus = dice === 6 || captured.length > 0 || to === HOME;
  return bonus ? rollAgain(s, now) : nextTurn(s, now);
}
