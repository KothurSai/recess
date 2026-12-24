import { z } from 'zod';
import { assertGame, type GameModule, type PlayerRef } from '../engine.js';
import { TICK_MS, dtOf, inputSchema, normDir, touching } from '../arena.js';
import { parseWith } from './util.js';

/**
 * Kho Kho — real-time. One team chases, the other runs; teams swap each innings.
 * The chasing team controls a single active chaser (control rotates between teammates on
 * every "Kho!"). Classic constraints make it Kho Kho rather than tag:
 *  - The active chaser can't cross the central lane except around the posts at either end.
 *  - Once running left or right, the chaser can't reverse until reaching a post.
 *  - Calling "Kho" next to a sitting square instantly hands over to a teammate there: the new
 *    chaser can start in any direction and on either side of the lane.
 * Tag a runner to put them out. Most tags across the innings wins.
 */

export const KHO = { w: 1000, h: 500, lane: 250, postL: 70, postR: 930, r: 17, chaser: 265, runner: 240 } as const;
export const SQUARES: [number, number][] = Array.from({ length: 8 }, (_, i) => [180 + i * 91, KHO.lane]);
const READY_MS = 2000;
const RESULT_MS = 2200;
const KHO_RANGE = 46;
const KHO_COOLDOWN_MS = 700;

const config = z.object({
  inningsSeconds: z.number().int().min(30).max(180).default(60),
  inningsEach: z.number().int().min(1).max(3).default(1),
});
export type KhoKhoConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [inputSchema, z.object({ type: z.literal('kho') })]);
export type KhoKhoAction = z.infer<typeof action>;

export interface Runner { id: string; x: number; y: number; r: number; dx: number; dy: number; out: boolean }
export interface Chaser { x: number; y: number; r: number; dx: number; dy: number; dirX: -1 | 0 | 1; controller: string; lastKho: number }

export interface KhoKhoState {
  cfg: KhoKhoConfig;
  names: Record<string, string>;
  teams: [string[], string[]];
  chasing: 0 | 1;
  innings: number;
  totalInnings: number;
  phase: 'ready' | 'play' | 'result' | 'done';
  runners: Record<string, Runner>;
  chaser: Chaser;
  tags: [number, number];
  /** Time each team has spent chasing. Level on tags? The faster chase wins, as in the real sport. */
  chaseMs: [number, number];
  inningsTags: { by: string; runner: string; at: number }[];
  message: string;
  left: string[];
  phaseEnds: number;
  playStart: number;
  lastTick: number;
  deadline: number | null;
}

const inPostZone = (x: number) => x < KHO.postL + 25 || x > KHO.postR - 25;

function splitTeams(players: PlayerRef[], shuffle: (p: PlayerRef[]) => PlayerRef[]): [string[], string[]] {
  const t0 = players.filter((p) => p.team === 0).map((p) => p.id);
  const t1 = players.filter((p) => p.team === 1).map((p) => p.id);
  if (t0.length && t1.length && t0.length + t1.length === players.length) return [t0, t1];
  const o = shuffle(players);
  return [o.filter((_, i) => i % 2 === 0).map((p) => p.id), o.filter((_, i) => i % 2 === 1).map((p) => p.id)];
}

export const khoKho: GameModule<KhoKhoState, KhoKhoAction, KhoKhoConfig> = {
  meta: {
    id: 'kho-kho',
    name: 'Kho Kho',
    tagline: 'Chase, tap, “Kho!”',
    category: 'playground',
    minPlayers: 2,
    maxPlayers: 12,
    teams: true,
    realtime: true,
    difficulty: 'hard',
    avgMinutes: 5,
    accent: 'green',
    rules: [
      'One team chases, the other runs. Teams swap after each innings.',
      'The chaser can’t cross the middle lane except around the posts at each end, and can’t turn back until reaching a post.',
      'Next to a sitting square, press K (or tap Kho!) to hand over to a teammate — the new chaser can go either way, on either side.',
      'Tag runners to get them out. Most tags wins; if it’s level, the team that chased faster wins.',
      'Move with the arrow keys / WASD, or drag on your phone.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 12, 'Kho Kho needs 2–12 players');
    const teams = splitTeams(players, ctx.rng.shuffle.bind(ctx.rng));
    const s: KhoKhoState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      teams,
      chasing: ctx.rng.pick([0, 1] as const),
      innings: 0,
      totalInnings: cfg.inningsEach * 2,
      phase: 'ready',
      runners: {},
      chaser: { x: 0, y: 0, r: KHO.r, dx: 0, dy: 0, dirX: 0, controller: '', lastKho: 0 },
      tags: [0, 0],
      chaseMs: [0, 0],
      inningsTags: [],
      message: '',
      left: [],
      phaseEnds: 0,
      playStart: 0,
      lastTick: ctx.now,
      deadline: ctx.now + TICK_MS,
    };
    return setupInnings(s, ctx.now);
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase !== 'done', 'The game is over');
    const s = structuredClone(state);
    if (act.type === 'input') {
      if (s.chaser.controller === playerId) {
        s.chaser.dx = act.dx;
        s.chaser.dy = act.dy;
      } else if (s.runners[playerId] && !s.runners[playerId]!.out) {
        s.runners[playerId]!.dx = act.dx;
        s.runners[playerId]!.dy = act.dy;
      }
      return s;
    }
    assertGame(s.phase === 'play', 'Wait for the whistle');
    assertGame(s.chaser.controller === playerId, 'Only the active chaser can call Kho');
    assertGame(ctx.now - s.chaser.lastKho >= KHO_COOLDOWN_MS, 'Too soon for another Kho');
    const near = SQUARES.map((sq, i) => ({ i, d: Math.hypot(sq[0] - s.chaser.x, sq[1] - s.chaser.y) })).filter((q) => q.d < KHO_RANGE).sort((a, b) => a.d - b.d)[0];
    assertGame(near, 'Get next to a sitting teammate to call Kho');
    const [sx, sy] = SQUARES[near.i]!;
    // The teammate rises on the side the chaser was pushing towards (or the far side).
    const side = s.chaser.dy !== 0 ? Math.sign(s.chaser.dy) : s.chaser.y < KHO.lane ? 1 : -1;
    s.chaser.x = sx;
    s.chaser.y = sy + side * (KHO.r + 14);
    s.chaser.dirX = 0;
    s.chaser.lastKho = ctx.now;
    const team = s.teams[s.chasing].filter((p) => !s.left.includes(p));
    s.chaser.controller = team[(team.indexOf(s.chaser.controller) + 1) % team.length]!;
    s.message = `Kho! ${s.names[s.chaser.controller]} is chasing`;
    return s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    const dt = dtOf(ctx.now, s.lastTick);
    s.lastTick = ctx.now;
    s.deadline = ctx.now + TICK_MS;
    if (s.phase === 'ready' || s.phase === 'result') {
      if (ctx.now >= s.phaseEnds) {
        if (s.phase === 'ready') {
          s.phase = 'play';
          s.playStart = ctx.now;
          s.message = '';
        } else {
          s.innings += 1;
          if (s.innings >= s.totalInnings) {
            s.phase = 'done';
            s.deadline = null;
            return s;
          }
          s.chasing = (1 - s.chasing) as 0 | 1;
          return setupInnings(s, ctx.now);
        }
      }
      return s;
    }

    // Runners move freely inside the court.
    for (const r of Object.values(s.runners)) {
      if (r.out) continue;
      const [dx, dy] = normDir(r.dx, r.dy);
      r.x = clamp(r.x + dx * KHO.runner * dt, r.r, KHO.w - r.r);
      r.y = clamp(r.y + dy * KHO.runner * dt, r.r, KHO.h - r.r);
    }
    // Chaser: direction lock + lane rule.
    const c = s.chaser;
    let [dx, dy] = normDir(c.dx, c.dy);
    if (inPostZone(c.x)) c.dirX = 0;
    if (c.dirX !== 0 && Math.sign(dx) === -c.dirX) dx = 0; // can't turn back mid-court
    if (c.dirX === 0 && Math.abs(dx) > 0.3 && !inPostZone(c.x)) c.dirX = Math.sign(dx) as -1 | 1;
    const nx = clamp(c.x + dx * KHO.chaser * dt, c.r, KHO.w - c.r);
    let ny = clamp(c.y + dy * KHO.chaser * dt, c.r, KHO.h - c.r);
    const sideBefore = Math.sign(c.y - KHO.lane);
    const sideAfter = Math.sign(ny - KHO.lane);
    if (!inPostZone(nx) && sideBefore !== 0 && sideAfter !== sideBefore) ny = KHO.lane + sideBefore * (c.r + 1);
    if (!inPostZone(nx) && Math.abs(ny - KHO.lane) < c.r) ny = KHO.lane + (sideBefore || 1) * (c.r + 1);
    c.x = nx;
    c.y = ny;

    for (const r of Object.values(s.runners)) {
      if (!r.out && touching(c, r, 1)) {
        r.out = true;
        s.tags[s.chasing] += 1;
        s.inningsTags.push({ by: c.controller, runner: r.id, at: ctx.now });
        s.message = `${s.names[c.controller]} tagged ${s.names[r.id]}!`;
      }
    }
    const allOut = Object.values(s.runners).every((r) => r.out);
    if (allOut || ctx.now - s.playStart >= s.cfg.inningsSeconds * 1000) {
      s.chaseMs ??= [0, 0];
      s.chaseMs[s.chasing] += Math.min(ctx.now - s.playStart, s.cfg.inningsSeconds * 1000);
      s.phase = 'result';
      s.phaseEnds = ctx.now + RESULT_MS;
      s.message = allOut ? 'All runners tagged!' : 'Time! Innings over';
    }
    return s;
  },

  removePlayer(state, playerId) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    for (const t of [0, 1] as const) {
      if (s.teams[t].every((p) => s.left.includes(p))) {
        s.phase = 'done';
        s.deadline = null;
        return s;
      }
    }
    if (s.runners[playerId]) s.runners[playerId]!.out = true;
    if (s.chaser.controller === playerId) {
      const team = s.teams[s.chasing].filter((p) => !s.left.includes(p));
      s.chaser.controller = team[0]!;
    }
    return s;
  },

  view(s) {
    const runners = Object.fromEntries(Object.entries(s.runners).map(([k, r]) => [k, { ...r, x: Math.round(r.x), y: Math.round(r.y) }]));
    return {
      ...s,
      runners,
      chaser: { ...s.chaser, x: Math.round(s.chaser.x), y: Math.round(s.chaser.y) },
      court: KHO,
      squares: SQUARES,
      timeLeftMs: s.phase === 'play' ? Math.max(0, s.cfg.inningsSeconds * 1000 - (s.lastTick - s.playStart)) : null,
    };
  },

  activePlayers: (s) => (s.phase === 'play' ? [s.chaser.controller, ...Object.values(s.runners).filter((r) => !r.out).map((r) => r.id)] : []),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const [a, b] = s.tags;
    const scores = Object.fromEntries([...s.teams[0].map((p) => [p, a]), ...s.teams[1].map((p) => [p, b])]);
    for (const t of [0, 1] as const)
      if (s.teams[t].every((p) => s.left.includes(p))) return { winners: s.teams[(1 - t) as 0 | 1], draw: false, scores, summary: 'Opponents left the field' };
    const [ta, tb] = s.chaseMs ?? [0, 0];
    if (a === b && a > 0 && Math.abs(ta - tb) >= 100) {
      const f = ta < tb ? 0 : 1;
      return { winners: s.teams[f], draw: false, scores, summary: `${f === 0 ? 'Blue' : 'Orange'} team wins: level on ${a} tag${a === 1 ? '' : 's'}, but ${(Math.abs(ta - tb) / 1000).toFixed(1)}s faster` };
    }
    if (a === b) return { winners: [], draw: true, scores, summary: `Level on ${a} tags each` };
    const w = a > b ? 0 : 1;
    return { winners: s.teams[w], draw: false, scores, summary: `${w === 0 ? 'Blue' : 'Orange'} team wins on tags, ${Math.max(a, b)}–${Math.min(a, b)}` };
  },
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function setupInnings(s: KhoKhoState, now: number): KhoKhoState {
  const chasers = s.teams[s.chasing].filter((p) => !s.left.includes(p));
  const runners = s.teams[(1 - s.chasing) as 0 | 1].filter((p) => !s.left.includes(p));
  s.runners = {};
  runners.forEach((id, i) => {
    const right = i % 2 === 0;
    s.runners[id] = { id, x: right ? KHO.w - 140 : 140, y: 80 + ((i * 97) % (KHO.h - 160)), r: KHO.r, dx: 0, dy: 0, out: false };
  });
  s.chaser = { x: KHO.postL, y: KHO.lane - 40, r: KHO.r, dx: 0, dy: 0, dirX: 0, controller: chasers[0]!, lastKho: 0 };
  s.inningsTags = [];
  s.phase = 'ready';
  s.phaseEnds = now + READY_MS;
  s.deadline = now + TICK_MS;
  s.message = `${s.names[chasers[0]!]} starts chasing`;
  return s;
}
