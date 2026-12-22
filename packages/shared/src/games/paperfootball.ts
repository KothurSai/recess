import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';
import { later } from './turns.js';

/**
 * Paper Football ("paper soccer"), the back-of-the-notebook classic.
 *
 * Field: a grid of points x ∈ [0, W], y ∈ [0, H] with goal points beyond the top (y = -1)
 * and bottom (y = H + 1) for x within the goal mouth. The ball moves one step to any of the
 * 8 neighbouring points along an unused line. Lines along the field border can't be used.
 * If the ball lands on a point that was already visited (or on the border), the same player
 * moves again ("bounce"). A player with no legal move loses the point. Seat 0 attacks the
 * top goal; seat 1 attacks the bottom goal. Reaching a goal point scores for that goal's attacker.
 */

const config = z.object({
  width: z.union([z.literal(6), z.literal(8), z.literal(10)]).default(8),
  height: z.union([z.literal(8), z.literal(10), z.literal(12)]).default(10),
  goalsToWin: z.number().int().min(1).max(3).default(1),
  turnSeconds: z.number().int().min(0).max(60).default(30),
});
export type PaperFootballConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('move'), dx: z.number().int().min(-1).max(1), dy: z.number().int().min(-1).max(1) });
export type PaperFootballAction = z.infer<typeof action>;

export type Pt = [number, number];

export interface PaperFootballState {
  cfg: PaperFootballConfig;
  names: Record<string, string>;
  players: [string, string];
  ball: Pt;
  /** Used lines in this point, as "x1,y1|x2,y2" (sorted). */
  edges: string[];
  /** Path of the current turn (for highlighting). */
  path: { player: number; from: Pt; to: Pt }[];
  turn: 0 | 1;
  goals: [number, number];
  lastGoal: { scorer: 0 | 1; how: 'goal' | 'stuck' } | null;
  winner: 0 | 1 | null;
  forfeit: boolean;
  deadline: number | null;
}

const key = (a: Pt, b: Pt) => {
  const [p, q] = a[1] < b[1] || (a[1] === b[1] && a[0] <= b[0]) ? [a, b] : [b, a];
  return `${p[0]},${p[1]}|${q[0]},${q[1]}`;
};

export function goalMouth(cfg: Pick<PaperFootballConfig, 'width'>): [number, number] {
  const mid = cfg.width / 2;
  return [mid - 1, mid + 1];
}

/** Valid point on the field, including goal points. */
function onField(cfg: PaperFootballConfig, [x, y]: Pt): boolean {
  const [g0, g1] = goalMouth(cfg);
  if (y === -1 || y === cfg.height + 1) return x >= g0 && x <= g1;
  return x >= 0 && x <= cfg.width && y >= 0 && y <= cfg.height;
}

function isBorder(cfg: PaperFootballConfig, [x, y]: Pt): boolean {
  const [g0, g1] = goalMouth(cfg);
  if (y === -1 || y === cfg.height + 1) return true;
  if (x === 0 || x === cfg.width) return true;
  // Goal lines: inside the mouth is open (no bounce), the posts and the rest are walls.
  if (y === 0 || y === cfg.height) return !(x > g0 && x < g1);
  return false;
}

/** Can the ball travel from a to b? */
export function canMove(s: Pick<PaperFootballState, 'cfg' | 'edges'>, a: Pt, b: Pt): boolean {
  const { cfg } = s;
  if (!onField(cfg, b)) return false;
  if (Math.abs(a[0] - b[0]) > 1 || Math.abs(a[1] - b[1]) > 1 || (a[0] === b[0] && a[1] === b[1])) return false;
  if (s.edges.includes(key(a, b))) return false;
  const [g0, g1] = goalMouth(cfg);
  // No running along a border line.
  for (const line of [0, cfg.width]) if (a[0] === line && b[0] === line) return false;
  for (const line of [0, cfg.height]) if (a[1] === line && b[1] === line) return false;
  // Entering a goal: only from inside the mouth (posts included), not around the post.
  const intoGoal = b[1] === -1 || b[1] === cfg.height + 1;
  if (intoGoal && !(a[0] >= g0 && a[0] <= g1)) return false;
  if ((a[1] === -1 || a[1] === cfg.height + 1) && !intoGoal) return false;
  // Leaving the field sideways past a goal-line wall is impossible.
  if ((b[1] < 0 || b[1] > cfg.height) && (b[0] < g0 || b[0] > g1)) return false;
  return true;
}

export const DIRS: Pt[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
export const legalMoves = (s: Pick<PaperFootballState, 'cfg' | 'edges' | 'ball'>): Pt[] =>
  DIRS.filter(([dx, dy]) => canMove(s, s.ball, [s.ball[0] + dx, s.ball[1] + dy]));

export const paperFootball: GameModule<PaperFootballState, PaperFootballAction, PaperFootballConfig> = {
  meta: {
    id: 'paper-football',
    name: 'Paper Football',
    tagline: 'Draw lines, bounce off old ones, sneak the ball into the goal.',
    category: 'paper',
    minPlayers: 2,
    maxPlayers: 2,
    difficulty: 'medium',
    avgMinutes: 6,
    accent: 'green',
    rules: [
      'The ball starts in the centre. On your turn, draw one line to any of the 8 neighbouring dots.',
      'You can’t reuse a line or run along the edge of the field.',
      'If you land on a dot that’s already been used (or the edge), you bounce and move again.',
      'Score by reaching the goal you attack. Get stuck with no move and your opponent scores.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length === 2, 'Paper Football needs exactly 2 players');
    const order = ctx.rng.shuffle(players);
    return kickOff(
      {
        cfg,
        names: Object.fromEntries(players.map((p) => [p.id, p.name])),
        players: [order[0]!.id, order[1]!.id],
        ball: [0, 0],
        edges: [],
        path: [],
        turn: 0,
        goals: [0, 0],
        lastGoal: null,
        winner: null,
        forfeit: false,
        deadline: null,
      },
      0,
      ctx.now,
    );
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.winner === null, 'The game is over');
    assertGame(state.players[state.turn] === playerId, "It's not your turn");
    return step(structuredClone(state), act.dx, act.dy, ctx.now);
  },

  deadline: (s) => (s.winner !== null ? null : s.deadline),

  tick(state, ctx) {
    if (state.winner !== null || state.deadline === null || ctx.now < state.deadline) return state;
    const moves = legalMoves(state);
    const [dx, dy] = ctx.rng.pick(moves);
    return step(structuredClone(state), dx, dy, ctx.now);
  },

  removePlayer(state, playerId) {
    if (state.winner !== null) return state;
    const i = state.players.indexOf(playerId);
    if (i < 0) return state;
    return { ...state, winner: (1 - i) as 0 | 1, forfeit: true, deadline: null };
  },

  view: (s) => ({ ...s, legal: legalMoves(s), mouth: goalMouth(s.cfg) }),
  activePlayers: (s) => (s.winner !== null ? [] : [s.players[s.turn]]),

  outcome(s) {
    if (s.winner === null) return null;
    const w = s.players[s.winner];
    const scores = { [s.players[0]]: s.goals[0], [s.players[1]]: s.goals[1] };
    return { winners: [w], draw: false, scores, summary: s.forfeit ? `${s.names[w]} wins by forfeit` : `${s.names[w]} wins ${Math.max(...s.goals)}–${Math.min(...s.goals)}` };
  },
};

function kickOff(s: PaperFootballState, firstMover: 0 | 1, now: number): PaperFootballState {
  s.ball = [s.cfg.width / 2, s.cfg.height / 2];
  s.edges = [];
  s.path = [];
  s.turn = firstMover;
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function score(s: PaperFootballState, scorer: 0 | 1, how: 'goal' | 'stuck', now: number): PaperFootballState {
  s.goals[scorer] += 1;
  s.lastGoal = { scorer, how };
  if (s.goals[scorer] >= s.cfg.goalsToWin) {
    s.winner = scorer;
    s.deadline = null;
    return s;
  }
  // The player who conceded kicks off.
  return kickOff(s, (1 - scorer) as 0 | 1, now);
}

function step(s: PaperFootballState, dx: number, dy: number, now: number): PaperFootballState {
  const from = s.ball;
  const to: Pt = [from[0] + dx, from[1] + dy];
  assertGame(canMove(s, from, to), 'You can’t draw that line');
  const wasVisited = s.edges.some((e) => e.split('|').includes(`${to[0]},${to[1]}`)) || (to[0] === s.cfg.width / 2 && to[1] === s.cfg.height / 2);
  s.edges.push(key(from, to));
  s.ball = to;
  if (s.path.length && s.path[s.path.length - 1]!.player !== s.turn) s.path = [];
  s.path.push({ player: s.turn, from, to });
  // Goal? Top goal is attacked by seat 0, bottom by seat 1 — either player can score an own goal.
  if (to[1] === -1) return score(s, 0, 'goal', now);
  if (to[1] === s.cfg.height + 1) return score(s, 1, 'goal', now);
  const bounce = wasVisited || isBorder(s.cfg, to);
  if (bounce) {
    // Bouncing into a dead end means the mover is stuck: the opponent scores.
    if (legalMoves(s).length === 0) return score(s, (1 - s.turn) as 0 | 1, 'stuck', now);
    s.deadline = later(now, s.cfg.turnSeconds);
    return s;
  }
  s.turn = (1 - s.turn) as 0 | 1;
  if (legalMoves(s).length === 0) return score(s, (1 - s.turn) as 0 | 1, 'stuck', now);
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}
