import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';

const config = z.object({
  size: z.number().int().min(3).max(10).default(6),
  turnSeconds: z.number().int().min(0).max(120).default(30),
});
export type SosConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('place'), cell: z.number().int().min(0).max(99), letter: z.enum(['S', 'O']) });
export type SosAction = z.infer<typeof action>;

export interface SosLine { cells: [number, number, number]; player: number }

export interface SosState {
  size: number;
  turnSeconds: number;
  board: ('S' | 'O' | null)[];
  owners: (number | null)[];
  players: string[];
  names: Record<string, string>;
  turn: number;
  scores: number[];
  lines: SosLine[];
  finished: boolean;
  forfeited: string[];
  lastCell: number | null;
  turnEndsAt: number | null;
}

const DIRS: [number, number][] = [[0, 1], [1, 0], [1, 1], [1, -1]];

/** All S-O-S triples that include `cell` on `board`. Exported for tests. */
export function sosLinesThrough(board: SosState['board'], size: number, cell: number): [number, number, number][] {
  const r0 = Math.floor(cell / size);
  const c0 = cell % size;
  const at = (r: number, c: number) => (r >= 0 && c >= 0 && r < size && c < size ? board[r * size + c] : null);
  const found: [number, number, number][] = [];
  for (const [dr, dc] of DIRS) {
    // The new cell can be position 0, 1 or 2 of the triple.
    for (let k = 0; k < 3; k++) {
      const sr = r0 - dr * k;
      const sc = c0 - dc * k;
      if (at(sr, sc) === 'S' && at(sr + dr, sc + dc) === 'O' && at(sr + 2 * dr, sc + 2 * dc) === 'S') {
        found.push([sr * size + sc, (sr + dr) * size + sc + dc, (sr + 2 * dr) * size + sc + 2 * dc]);
      }
    }
  }
  return found;
}

export const sos: GameModule<SosState, SosAction, SosConfig> = {
  meta: {
    id: 'sos',
    name: 'SOS',
    tagline: 'Spell S-O-S in any direction. Every one scores — and earns another go.',
    category: 'paper',
    minPlayers: 2,
    maxPlayers: 4,
    difficulty: 'medium',
    avgMinutes: 5,
    accent: 'red',
    rules: [
      'On your turn, write an S or an O in any empty square.',
      'If you complete S-O-S in a line (across, down or diagonal), you score a point for each one and play again.',
      'When the grid is full, the most SOS wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 4, 'SOS needs 2–4 players');
    const order = ctx.rng.shuffle(players);
    return {
      size: cfg.size,
      turnSeconds: cfg.turnSeconds,
      board: Array(cfg.size * cfg.size).fill(null),
      owners: Array(cfg.size * cfg.size).fill(null),
      players: order.map((p) => p.id),
      names: Object.fromEntries(order.map((p) => [p.id, p.name])),
      turn: 0,
      scores: order.map(() => 0),
      lines: [],
      finished: false,
      forfeited: [],
      lastCell: null,
      turnEndsAt: cfg.turnSeconds ? ctx.now + cfg.turnSeconds * 1000 : null,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.finished, 'The game is over');
    assertGame(state.players[state.turn] === playerId, "It's not your turn");
    return place(state, act.cell, act.letter, ctx.now);
  },

  deadline: (s) => (s.finished ? null : s.turnEndsAt),

  tick(state, ctx) {
    if (state.finished || !state.turnEndsAt || ctx.now < state.turnEndsAt) return state;
    const empty = state.board.flatMap((v, i) => (v === null ? [i] : []));
    return place(state, ctx.rng.pick(empty), ctx.rng.pick(['S', 'O'] as const), ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.finished || state.forfeited.includes(playerId)) return state;
    const forfeited = [...state.forfeited, playerId];
    if (state.players.length - forfeited.length <= 1) return { ...state, forfeited, finished: true, turnEndsAt: null };
    const next = { ...state, forfeited };
    if (state.players[state.turn] === playerId) {
      next.turn = nextTurn(next, state.turn);
      next.turnEndsAt = state.turnSeconds ? ctx.now + state.turnSeconds * 1000 : null;
    }
    return next;
  },

  view: (s) => s,
  activePlayers: (s) => (s.finished ? [] : [s.players[s.turn]!]),

  outcome(s) {
    if (!s.finished) return null;
    const scores = Object.fromEntries(s.players.map((p, i) => [p, s.scores[i]!]));
    const alive = s.players.map((p, i) => ({ p, i })).filter(({ p }) => !s.forfeited.includes(p));
    const best = Math.max(...alive.map(({ i }) => s.scores[i]!));
    const winners = alive.filter(({ i }) => s.scores[i] === best).map(({ p }) => p);
    const stats = Object.fromEntries(s.players.map((p, i) => [p, { sos: s.scores[i]! }]));
    if (winners.length > 1) return { winners: [], draw: true, scores, summary: `Tie at ${best} SOS`, stats };
    return { winners, draw: false, scores, summary: `${s.names[winners[0]!]} wins with ${best} SOS`, stats };
  },
};

function nextTurn(s: SosState, from: number): number {
  for (let k = 1; k <= s.players.length; k++) {
    const i = (from + k) % s.players.length;
    if (!s.forfeited.includes(s.players[i]!)) return i;
  }
  return from;
}

function place(state: SosState, cell: number, letter: 'S' | 'O', now: number): SosState {
  assertGame(cell >= 0 && cell < state.board.length, 'That square is off the board');
  assertGame(state.board[cell] === null, 'That square is already filled');
  const board = state.board.slice();
  board[cell] = letter;
  const owners = state.owners.slice();
  owners[cell] = state.turn;
  const made = sosLinesThrough(board, state.size, cell);
  const scores = state.scores.slice();
  scores[state.turn]! += made.length;
  const finished = board.every((v) => v !== null);
  const next: SosState = {
    ...state,
    board,
    owners,
    scores,
    lines: [...state.lines, ...made.map((cells) => ({ cells, player: state.turn }))],
    lastCell: cell,
    finished,
  };
  next.turn = finished || made.length > 0 ? state.turn : nextTurn(next, state.turn);
  next.turnEndsAt = finished || !state.turnSeconds ? null : now + state.turnSeconds * 1000;
  return next;
}
