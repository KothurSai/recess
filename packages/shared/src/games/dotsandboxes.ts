import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';

const config = z.object({
  rows: z.number().int().min(1).max(8).default(4),
  cols: z.number().int().min(2).max(8).default(4),
  turnSeconds: z.number().int().min(0).max(120).default(30),
});
export type DotsConfig = z.infer<typeof config>;

const action = z.object({
  type: z.literal('line'),
  o: z.enum(['h', 'v']),
  r: z.number().int().min(0).max(8),
  c: z.number().int().min(0).max(8),
});
export type DotsAction = z.infer<typeof action>;

/**
 * Grid model: `rows` x `cols` boxes.
 *  h[r][c] – horizontal line above box (r,c); r ∈ [0, rows], c ∈ [0, cols)
 *  v[r][c] – vertical line left of box (r,c);  r ∈ [0, rows), c ∈ [0, cols]
 * Line values hold the player index that drew it (or -1).
 */
export interface DotsState {
  rows: number;
  cols: number;
  turnSeconds: number;
  h: number[][];
  v: number[][];
  boxes: number[][]; // owner index or -1
  players: string[];
  names: Record<string, string>;
  turn: number;
  scores: number[];
  lastMove: { o: 'h' | 'v'; r: number; c: number; player: string } | null;
  finished: boolean;
  forfeited: string[];
  turnEndsAt: number | null;
}

const grid = (r: number, c: number) => Array.from({ length: r }, () => Array<number>(c).fill(-1));

export const dotsAndBoxes: GameModule<DotsState, DotsAction, DotsConfig> = {
  meta: {
    id: 'dots-and-boxes',
    name: 'Dots and Boxes',
    tagline: 'Join the dots, steal the boxes, never give away the chain.',
    category: 'paper',
    minPlayers: 2,
    maxPlayers: 4,
    difficulty: 'medium',
    avgMinutes: 6,
    accent: 'green',
    rules: [
      'On your turn, draw one line between two neighbouring dots.',
      'Close the fourth side of a box and it is yours — and you go again.',
      'When every line is drawn, the player with the most boxes wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 4, 'Dots and Boxes needs 2–4 players');
    const order = ctx.rng.shuffle(players);
    return {
      rows: cfg.rows,
      cols: cfg.cols,
      turnSeconds: cfg.turnSeconds,
      h: grid(cfg.rows + 1, cfg.cols),
      v: grid(cfg.rows, cfg.cols + 1),
      boxes: grid(cfg.rows, cfg.cols),
      players: order.map((p) => p.id),
      names: Object.fromEntries(order.map((p) => [p.id, p.name])),
      turn: 0,
      scores: order.map(() => 0),
      lastMove: null,
      finished: false,
      forfeited: [],
      turnEndsAt: cfg.turnSeconds ? ctx.now + cfg.turnSeconds * 1000 : null,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.finished, 'The game is over');
    assertGame(state.players[state.turn] === playerId, "It's not your turn");
    return draw(state, act.o, act.r, act.c, ctx.now);
  },

  deadline: (s) => (s.finished ? null : s.turnEndsAt),

  tick(state, ctx) {
    if (state.finished || !state.turnEndsAt || ctx.now < state.turnEndsAt) return state;
    const free: [('h' | 'v'), number, number][] = [];
    state.h.forEach((row, r) => row.forEach((v, c) => v < 0 && free.push(['h', r, c])));
    state.v.forEach((row, r) => row.forEach((v, c) => v < 0 && free.push(['v', r, c])));
    const [o, r, c] = ctx.rng.pick(free);
    return draw(state, o, r, c, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.finished || state.forfeited.includes(playerId)) return state;
    const forfeited = [...state.forfeited, playerId];
    const remaining = state.players.filter((p) => !forfeited.includes(p));
    if (remaining.length <= 1) return { ...state, forfeited, finished: true, turnEndsAt: null };
    let next = { ...state, forfeited };
    if (state.players[state.turn] === playerId) {
      next = { ...next, turn: nextTurn(next, state.turn), turnEndsAt: state.turnSeconds ? ctx.now + state.turnSeconds * 1000 : null };
    }
    return next;
  },

  view: (s) => s,
  activePlayers: (s) => (s.finished ? [] : [s.players[s.turn]!]),

  outcome(s) {
    if (!s.finished) return null;
    const alive = s.players.map((p, i) => ({ p, i })).filter(({ p }) => !s.forfeited.includes(p));
    const scores = Object.fromEntries(s.players.map((p, i) => [p, s.scores[i]!]));
    const best = Math.max(...alive.map(({ i }) => s.scores[i]!));
    const winners = alive.filter(({ i }) => s.scores[i] === best).map(({ p }) => p);
    if (winners.length > 1) return { winners: [], draw: true, scores, summary: `Tie at ${best} boxes` };
    return {
      winners,
      draw: false,
      scores,
      summary: `${s.names[winners[0]!]} wins with ${best} boxes`,
      stats: Object.fromEntries(s.players.map((p, i) => [p, { boxes: s.scores[i]! }])),
    };
  },
};

function nextTurn(s: DotsState, from: number): number {
  for (let k = 1; k <= s.players.length; k++) {
    const i = (from + k) % s.players.length;
    if (!s.forfeited.includes(s.players[i]!)) return i;
  }
  return from;
}

function draw(state: DotsState, o: 'h' | 'v', r: number, c: number, now: number): DotsState {
  const lines = o === 'h' ? state.h : state.v;
  assertGame(r < lines.length && c < (lines[0]?.length ?? 0), 'That line is off the grid');
  assertGame(lines[r]![c] === -1, 'That line is already drawn');
  const h = state.h.map((row) => row.slice());
  const v = state.v.map((row) => row.slice());
  const boxes = state.boxes.map((row) => row.slice());
  (o === 'h' ? h : v)[r]![c] = state.turn;

  const candidates: [number, number][] = o === 'h' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]];
  let closed = 0;
  for (const [br, bc] of candidates) {
    if (br < 0 || bc < 0 || br >= state.rows || bc >= state.cols) continue;
    const done = h[br]![bc]! >= 0 && h[br + 1]![bc]! >= 0 && v[br]![bc]! >= 0 && v[br]![bc + 1]! >= 0;
    if (done && boxes[br]![bc] === -1) {
      boxes[br]![bc] = state.turn;
      closed++;
    }
  }
  const scores = state.scores.slice();
  scores[state.turn]! += closed;
  const finished = boxes.every((row) => row.every((b) => b >= 0));
  const next: DotsState = {
    ...state,
    h,
    v,
    boxes,
    scores,
    lastMove: { o, r, c, player: state.players[state.turn]! },
    finished,
  };
  // Completing a box earns another turn.
  next.turn = finished || closed > 0 ? state.turn : nextTurn(next, state.turn);
  next.turnEndsAt = finished || !state.turnSeconds ? null : now + state.turnSeconds * 1000;
  return next;
}
