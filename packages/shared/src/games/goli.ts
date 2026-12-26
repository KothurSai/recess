import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { SHOT_INTRO_MS, simulate, shotVelocity, type Disc, type Table } from '../physics.js';
import { parseWith } from './util.js';
import { later, nextActive, rankOutcome } from './turns.js';

/**
 * Goli (marbles), the ring game. Thirteen marbles sit in a cross inside a chalk ring.
 * On your turn you shoot your shooter from the edge of the ring. Every marble you knock
 * out of the ring is yours. Knock at least one out and you shoot again (two in a row at most) — from wherever
 * your shooter stopped if it's still inside the ring. Most marbles when the ring is empty wins.
 */

const W = 1000;
export const RING = { x: 500, y: 500, r: 320 };
const MARBLE_R = 12;
const SHOOTER_R = 15;
const MAX_SPEED = 1700;
/** Shots in a row before the ring passes on, so nobody clears it while the others watch. */
export const MAX_RUN = 2;

export const GOLI_TABLE: Table = { w: W, h: W, friction: 360, rail: 0.45, walls: true, disc: 0.92, pockets: [] };

const config = z.object({
  marbles: z.union([z.literal(9), z.literal(13), z.literal(17)]).default(13),
  shotsEach: z.number().int().min(5).max(30).default(12),
  turnSeconds: z.number().int().min(10).max(60).default(25),
});
export type GoliConfig = z.infer<typeof config>;

const action = z.object({
  type: z.literal('shoot'),
  /** Where on the ring edge to shoot from (radians around the ring). Ignored when continuing from inside. */
  from: z.number().min(-Math.PI * 2).max(Math.PI * 2),
  angle: z.number().min(-Math.PI * 2).max(Math.PI * 2),
  power: z.number().min(0.05).max(1),
});
export type GoliAction = z.infer<typeof action>;

export interface GoliShot { player: string; /** Shot from here. */ at: [number, number]; angle: number; power: number; tracks: number[][]; hits: [number, number][]; ids: string[]; durationMs: number; captured: string[]; continues: boolean }

export interface GoliState {
  cfg: GoliConfig;
  names: Record<string, string>;
  players: string[];
  marbles: Disc[];
  turn: number;
  /** Resting spot of the shooter when the turn continues from inside the ring. */
  shooterAt: [number, number] | null;
  captured: Record<string, number>;
  shots: Record<string, number>;
  /** Shots taken in the current turn. */
  run: number;
  last: GoliShot | null;
  left: string[];
  finished: boolean;
  deadline: number | null;
}

export function initialMarbles(n: number): Disc[] {
  const out: Disc[] = [];
  const gap = MARBLE_R * 2 + 12;
  const arm = (n - 1) / 4;
  out.push({ id: 'm0', x: RING.x, y: RING.y, vx: 0, vy: 0, r: MARBLE_R, m: 1 });
  let k = 1;
  for (let i = 1; i <= arm; i++)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
      out.push({ id: `m${k++}`, x: RING.x + dx * gap * i, y: RING.y + dy * gap * i, vx: 0, vy: 0, r: MARBLE_R, m: 1 });
  return out;
}

/** Where the shooter sits when shooting from the ring's edge. */
const edgeSpot = (from: number): [number, number] => [RING.x + Math.cos(from) * (RING.r + SHOOTER_R), RING.y + Math.sin(from) * (RING.r + SHOOTER_R)];
const blocked = (marbles: Disc[], x: number, y: number) => marbles.some((m) => !m.out && Math.hypot(m.x - x, m.y - y) < m.r + SHOOTER_R);

const insideRing = (x: number, y: number) => Math.hypot(x - RING.x, y - RING.y) < RING.r;

export const goli: GameModule<GoliState, GoliAction, GoliConfig> = {
  meta: {
    id: 'goli',
    name: 'Goli',
    tagline: 'Marbles, aim and bragging rights.',
    category: 'playground',
    minPlayers: 2,
    maxPlayers: 6,
    difficulty: 'medium',
    avgMinutes: 8,
    accent: 'blue',
    rules: [
      'Marbles sit in a cross inside the ring. Shoot your marble from the edge of the ring.',
      'Every marble you knock out of the ring is yours to keep.',
      'Knock one out and you shoot again — from where your marble stopped, if it’s still inside. Two shots in a row at most, and the opening shot is always just one.',
      'When the ring is empty (or everyone’s shots are used up), most marbles wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 6, 'Goli needs 2–6 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: order,
      marbles: initialMarbles(cfg.marbles),
      turn: 0,
      shooterAt: null,
      captured: Object.fromEntries(order.map((p) => [p, 0])),
      shots: Object.fromEntries(order.map((p) => [p, 0])),
      run: 0,
      last: null,
      left: [],
      finished: false,
      deadline: later(ctx.now, cfg.turnSeconds),
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.finished, 'The game is over');
    assertGame(state.players[state.turn] === playerId, "It's not your turn");
    return shoot(structuredClone(state), act.from, act.angle, act.power, ctx.now);
  },

  deadline: (s) => (s.finished ? null : s.deadline),

  tick(state, ctx) {
    if (state.finished || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    // Any clear spot will do; with this few marbles one always exists.
    let from = ctx.rng.next() * Math.PI * 2;
    for (let i = 0; i < 72 && blocked(s.marbles, ...edgeSpot(from)); i++) from = (from + Math.PI / 36) % (Math.PI * 2);
    const [x, y] = s.shooterAt ?? [RING.x + Math.cos(from) * RING.r, RING.y + Math.sin(from) * RING.r];
    return shoot(s, from, Math.atan2(RING.y - y, RING.x - x) + (ctx.rng.next() - 0.5) * 0.4, 0.5, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.finished || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.players.length - s.left.length < 2) {
      s.finished = true;
      s.deadline = null;
      return s;
    }
    if (s.players[s.turn] === playerId) {
      s.shooterAt = null;
      s.run = 0;
      s.turn = nextActive(s.players, s.turn, (p) => s.left.includes(p));
      s.deadline = later(ctx.now, s.cfg.turnSeconds);
    }
    return s;
  },

  view: (s) => ({ ...s, ring: RING }),
  activePlayers: (s) => (s.finished ? [] : [s.players[s.turn]!]),

  outcome(s) {
    if (!s.finished) return null;
    const r = rankOutcome(s.captured, s.players.filter((p) => !s.left.includes(p)));
    return { winners: r.winners, draw: r.draw, scores: s.captured, summary: r.draw ? `Tied on ${r.top} marbles` : `${s.names[r.winners[0]!]} won ${r.top} marbles` };
  },
};

function shoot(s: GoliState, from: number, angle: number, power: number, now: number): GoliState {
  const player = s.players[s.turn]!;
  const [x, y] = s.shooterAt ?? edgeSpot(from);
  assertGame(!blocked(s.marbles, x, y), 'Your marble is touching another — pick another spot');
  const { vx, vy } = shotVelocity(angle, power, MAX_SPEED);
  const res = simulate([...s.marbles.filter((m) => !m.out), { id: 'shooter', x, y, vx, vy, r: SHOOTER_R, m: 1.5 }], GOLI_TABLE, 'shooter');
  const after = new Map(res.discs.map((d) => [d.id, d]));
  const captured: string[] = [];
  s.marbles = s.marbles.map((m) => {
    if (m.out) return m;
    const d = after.get(m.id)!;
    // Knocked fully out of the ring = captured.
    if (!insideRing(d.x, d.y) && Math.hypot(d.x - RING.x, d.y - RING.y) > RING.r + d.r) {
      captured.push(m.id);
      return { ...d, out: true, vx: 0, vy: 0 };
    }
    return { ...d, vx: 0, vy: 0 };
  });
  s.captured[player] = (s.captured[player] ?? 0) + captured.length;
  s.shots[player] = (s.shots[player] ?? 0) + 1;
  const shooter = after.get('shooter')!;
  s.run = (s.run ?? 0) + 1;
  // Breaking the cross is the easiest shot of the game, so the opening shot never earns another.
  const opening = Object.values(s.shots).reduce((a, b) => a + b, 0) === 1;
  const continues = captured.length > 0 && !opening && s.run < MAX_RUN && (s.shots[player] ?? 0) < s.cfg.shotsEach;
  s.last = { player, at: [Math.round(x), Math.round(y)], angle, power, tracks: res.tracks, hits: res.hits, ids: res.ids, durationMs: res.durationMs, captured, continues };
  const ringEmpty = s.marbles.every((m) => m.out);
  const allShotsUsed = s.players.filter((p) => !s.left.includes(p)).every((p) => (s.shots[p] ?? 0) >= s.cfg.shotsEach);
  if (ringEmpty || allShotsUsed) {
    s.finished = true;
    s.deadline = null;
    return s;
  }
  if (continues) {
    // Stopped against another marble? There'd be no legal shot from there, so play on from the edge.
    const at: [number, number] = [Math.round(shooter.x), Math.round(shooter.y)];
    s.shooterAt = insideRing(...at) && !blocked(s.marbles, ...at) ? at : null;
  } else {
    s.shooterAt = null;
    s.run = 0;
    // Next player who still has shots.
    s.turn = nextActive(s.players, s.turn, (p) => s.left.includes(p) || (s.shots[p] ?? 0) >= s.cfg.shotsEach);
  }
  s.deadline = later(now + SHOT_INTRO_MS + res.durationMs, s.cfg.turnSeconds);
  return s;
}
