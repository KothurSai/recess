import { z } from 'zod';
import { assertGame, type GameModule, type PlayerRef } from '../engine.js';
import { TICK_MS, dtOf, inputSchema, normDir, touching } from '../arena.js';
import { gaussian } from '../physics.js';
import { parseWith } from './util.js';

/**
 * Lagori (Seven Stones).
 *  1. Aim: the hitting team throws the ball at the pile of seven stones (3 attempts between them).
 *     The server adds a little wobble and decides whether the pile is hit.
 *  2. Rebuild (real time): stones scatter. Hitters race to stack them back, biggest first —
 *     you can only pick up the stone that's needed next. Seekers chase with the ball: throw it
 *     at a hitter, or tag them with it in hand, to put them out. The ball-holder moves slowly.
 * Hitters score 5 for a rebuilt pile; seekers score 1 per hitter out (2 if every throw misses).
 * Teams swap roles each round.
 */

export const LAGORI = { w: 1000, h: 640, cx: 520, cy: 320, pileR: 48, r: 17, hitter: 245, seeker: 250, holder: 150, ballSpeed: 700, ballRange: 520, throwX: 110 } as const;
const STONES = 7;
const READY_MS = 1500;
const SCATTER_MS = 1300;
const RESULT_MS = 2200;
const AIM_SECONDS = 15;

const config = z.object({
  roundsEach: z.number().int().min(1).max(4).default(2),
  rebuildSeconds: z.number().int().min(30).max(120).default(60),
});
export type LagoriConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  inputSchema,
  z.object({ type: z.literal('throw'), angle: z.number().min(-Math.PI * 2).max(Math.PI * 2), power: z.number().min(0.05).max(1).optional() }),
]);
export type LagoriAction = z.infer<typeof action>;

export interface LagoriMover { id: string; x: number; y: number; r: number; dx: number; dy: number; team: 0 | 1; out: boolean; carrying: number | null }
export interface Stone { i: number; x: number; y: number; placed: boolean }
export interface LagoriBall { x: number; y: number; vx: number; vy: number; travelled: number; holder: string | null; thrownBy: string | null }

export interface LagoriState {
  cfg: LagoriConfig;
  names: Record<string, string>;
  teams: [string[], string[]];
  hitting: 0 | 1;
  round: number;
  totalRounds: number;
  phase: 'aim' | 'scatter' | 'ready' | 'rebuild' | 'result' | 'done';
  attemptsLeft: number;
  thrower: string;
  lastThrow: { from: [number, number]; to: [number, number]; hit: boolean } | null;
  movers: Record<string, LagoriMover>;
  stones: Stone[];
  stacked: number;
  ball: LagoriBall;
  points: [number, number];
  message: string;
  left: string[];
  phaseEnds: number;
  playStart: number;
  lastTick: number;
  deadline: number | null;
}

function splitTeams(players: PlayerRef[], shuffle: (p: PlayerRef[]) => PlayerRef[]): [string[], string[]] {
  const t0 = players.filter((p) => p.team === 0).map((p) => p.id);
  const t1 = players.filter((p) => p.team === 1).map((p) => p.id);
  if (t0.length && t1.length && t0.length + t1.length === players.length) return [t0, t1];
  const o = shuffle(players);
  return [o.filter((_, i) => i % 2 === 0).map((p) => p.id), o.filter((_, i) => i % 2 === 1).map((p) => p.id)];
}

/** Shortest distance from point p to segment ab. */
function segDist(p: [number, number], a: [number, number], b: [number, number]) {
  const [px, py] = p;
  const [ax, ay] = a;
  const [bx, by] = b;
  const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l2));
  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const lagori: GameModule<LagoriState, LagoriAction, LagoriConfig> = {
  meta: {
    id: 'lagori',
    name: 'Lagori',
    tagline: 'Knock the seven stones, rebuild before you are tagged.',
    category: 'playground',
    minPlayers: 2,
    maxPlayers: 12,
    teams: true,
    realtime: true,
    difficulty: 'hard',
    avgMinutes: 8,
    accent: 'purple',
    rules: [
      'Hitters get three throws between them to knock down the pile of seven stones.',
      'Once the pile falls, hitters race to stack the stones back, biggest first — you can only pick up the stone that’s needed next.',
      'Seekers grab the ball and throw it at hitters (or tag them with it) to put them out. Whoever holds the ball moves slowly.',
      'Rebuild the pile for 5 points. Seekers score a point for every hitter out. Teams swap each round.',
      'Move with arrow keys / WASD; aim and click (or tap) to throw.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 12, 'Lagori needs 2–12 players');
    const teams = splitTeams(players, ctx.rng.shuffle.bind(ctx.rng));
    const s: LagoriState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      teams,
      hitting: ctx.rng.pick([0, 1] as const),
      round: 0,
      totalRounds: cfg.roundsEach * 2,
      phase: 'aim',
      attemptsLeft: 3,
      thrower: '',
      lastThrow: null,
      movers: {},
      stones: [],
      stacked: STONES,
      ball: { x: 0, y: 0, vx: 0, vy: 0, travelled: 0, holder: null, thrownBy: null },
      points: [0, 0],
      message: '',
      left: [],
      phaseEnds: 0,
      playStart: 0,
      lastTick: ctx.now,
      deadline: null,
    };
    return setupRound(s, ctx.now);
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase !== 'done', 'The game is over');
    const s = structuredClone(state);
    const me = s.movers[playerId];
    assertGame(me && !s.left.includes(playerId), 'You’re not on the field');
    if (act.type === 'input') {
      me.dx = act.dx;
      me.dy = act.dy;
      return s;
    }
    if (s.phase === 'aim') {
      assertGame(s.thrower === playerId, 'It’s not your throw');
      return aimThrow(s, act.angle, act.power ?? 0.8, ctx.rng.next, ctx.now);
    }
    assertGame(s.phase === 'rebuild', 'Not now');
    assertGame(s.ball.holder === playerId, 'You don’t have the ball');
    s.ball.holder = null;
    s.ball.thrownBy = playerId;
    s.ball.x = me.x;
    s.ball.y = me.y;
    s.ball.vx = Math.cos(act.angle) * LAGORI.ballSpeed;
    s.ball.vy = Math.sin(act.angle) * LAGORI.ballSpeed;
    s.ball.travelled = 0;
    return s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'aim') {
      // Too slow to throw: a hurried throw roughly at the pile.
      const t = s.movers[s.thrower]!;
      return aimThrow(s, Math.atan2(LAGORI.cy - t.y, LAGORI.cx - t.x) + gaussian(ctx.rng.next, 0.25), 0.8, ctx.rng.next, ctx.now);
    }
    if (s.phase === 'scatter' || s.phase === 'ready' || s.phase === 'result') {
      if (ctx.now < s.phaseEnds) {
        s.deadline = ctx.now + TICK_MS;
        return s;
      }
      if (s.phase === 'scatter') {
        s.phase = 'ready';
        s.phaseEnds = ctx.now + READY_MS;
        s.deadline = ctx.now + TICK_MS;
        s.lastTick = ctx.now;
        return s;
      }
      if (s.phase === 'ready') {
        s.phase = 'rebuild';
        s.playStart = ctx.now;
        s.lastTick = ctx.now;
        s.deadline = ctx.now + TICK_MS;
        s.message = 'Rebuild!';
        return s;
      }
      s.round += 1;
      if (s.round >= s.totalRounds) {
        s.phase = 'done';
        s.deadline = null;
        return s;
      }
      s.hitting = (1 - s.hitting) as 0 | 1;
      return setupRound(s, ctx.now);
    }
    return rebuildTick(s, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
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
    const m = s.movers[playerId];
    if (m) {
      m.out = true;
      if (m.carrying !== null) m.carrying = null;
    }
    if (s.ball.holder === playerId) s.ball.holder = null;
    if (s.phase === 'aim' && s.thrower === playerId) {
      const hitters = s.teams[s.hitting].filter((p) => !s.left.includes(p));
      s.thrower = hitters[0]!;
      s.deadline = ctx.now + AIM_SECONDS * 1000;
    }
    return s;
  },

  view(s) {
    const r = (n: number) => Math.round(n);
    return {
      ...s,
      movers: Object.fromEntries(Object.entries(s.movers).map(([k, m]) => [k, { ...m, x: r(m.x), y: r(m.y) }])),
      stones: s.stones.map((st) => ({ ...st, x: r(st.x), y: r(st.y) })),
      ball: { ...s.ball, x: r(s.ball.x), y: r(s.ball.y) },
      field: LAGORI,
      timeLeftMs: s.phase === 'rebuild' ? Math.max(0, s.cfg.rebuildSeconds * 1000 - (s.lastTick - s.playStart)) : null,
    };
  },

  activePlayers(s) {
    if (s.phase === 'aim') return [s.thrower];
    if (s.phase === 'rebuild') return Object.values(s.movers).filter((m) => !m.out && !s.left.includes(m.id)).map((m) => m.id);
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const [a, b] = s.points;
    const scores = Object.fromEntries([...s.teams[0].map((p) => [p, a]), ...s.teams[1].map((p) => [p, b])]);
    for (const t of [0, 1] as const)
      if (s.teams[t].every((p) => s.left.includes(p))) return { winners: s.teams[(1 - t) as 0 | 1], draw: false, scores, summary: 'Opponents left the field' };
    if (a === b) return { winners: [], draw: true, scores, summary: `Level at ${a}–${b}` };
    const w = a > b ? 0 : 1;
    return { winners: s.teams[w], draw: false, scores, summary: `${w === 0 ? 'Blue' : 'Orange'} team wins ${Math.max(a, b)}–${Math.min(a, b)}` };
  },
};

function setupRound(s: LagoriState, now: number): LagoriState {
  const hitters = s.teams[s.hitting].filter((p) => !s.left.includes(p));
  const seekers = s.teams[(1 - s.hitting) as 0 | 1].filter((p) => !s.left.includes(p));
  s.movers = {};
  hitters.forEach((id, i) => (s.movers[id] = { id, x: LAGORI.throwX, y: LAGORI.cy + (i - (hitters.length - 1) / 2) * 60, r: LAGORI.r, dx: 0, dy: 0, team: s.hitting, out: false, carrying: null }));
  seekers.forEach((id, i) => (s.movers[id] = { id, x: LAGORI.cx + 230, y: LAGORI.cy + (i - (seekers.length - 1) / 2) * 70, r: LAGORI.r, dx: 0, dy: 0, team: (1 - s.hitting) as 0 | 1, out: false, carrying: null }));
  s.stones = Array.from({ length: STONES }, (_, i) => ({ i, x: LAGORI.cx, y: LAGORI.cy, placed: true }));
  s.stacked = STONES;
  s.ball = { x: LAGORI.cx + 200, y: LAGORI.cy, vx: 0, vy: 0, travelled: 0, holder: null, thrownBy: null };
  s.attemptsLeft = 3;
  s.thrower = hitters[0]!;
  s.lastThrow = null;
  s.phase = 'aim';
  s.message = `${s.names[s.thrower]} to throw`;
  s.deadline = now + AIM_SECONDS * 1000;
  s.lastTick = now;
  return s;
}

function aimThrow(s: LagoriState, angle: number, power: number, next: () => number, now: number): LagoriState {
  const t = s.movers[s.thrower]!;
  const a = angle + gaussian(next, 0.035);
  const dist = power * 900;
  const from: [number, number] = [t.x, t.y];
  const to: [number, number] = [t.x + Math.cos(a) * dist, t.y + Math.sin(a) * dist];
  const hit = segDist([LAGORI.cx, LAGORI.cy], from, to) < LAGORI.pileR * 0.75;
  s.lastThrow = { from, to: [Math.round(to[0]), Math.round(to[1])], hit };
  s.attemptsLeft -= 1;
  if (hit) {
    // Scatter the stones away from the throw direction.
    s.stones = s.stones.map((st) => {
      const dir = a + gaussian(next, 0.9);
      const d = 90 + next() * 230;
      return { ...st, placed: false, x: clamp(LAGORI.cx + Math.cos(dir) * d, 30, LAGORI.w - 30), y: clamp(LAGORI.cy + Math.sin(dir) * d, 30, LAGORI.h - 30) };
    });
    s.stacked = 0;
    s.ball = { x: clamp(to[0], 20, LAGORI.w - 20), y: clamp(to[1], 20, LAGORI.h - 20), vx: 0, vy: 0, travelled: 0, holder: null, thrownBy: null };
    s.phase = 'scatter';
    s.phaseEnds = now + SCATTER_MS;
    s.deadline = now + TICK_MS;
    s.message = 'The pile is down!';
    return s;
  }
  if (s.attemptsLeft <= 0) {
    s.points[(1 - s.hitting) as 0 | 1] += 2;
    s.phase = 'result';
    s.phaseEnds = now + RESULT_MS;
    s.deadline = now + TICK_MS;
    s.message = 'Three misses! Seekers +2';
    return s;
  }
  const hitters = s.teams[s.hitting].filter((p) => !s.left.includes(p));
  s.thrower = hitters[(hitters.indexOf(s.thrower) + 1) % hitters.length]!;
  s.message = `Missed! ${s.names[s.thrower]} to throw`;
  s.deadline = now + AIM_SECONDS * 1000;
  return s;
}

function rebuildTick(s: LagoriState, now: number): LagoriState {
  const dt = dtOf(now, s.lastTick);
  s.lastTick = now;
  s.deadline = now + TICK_MS;
  const seekTeam = (1 - s.hitting) as 0 | 1;
  for (const m of Object.values(s.movers)) {
    if (m.out) continue;
    const [dx, dy] = normDir(m.dx, m.dy);
    const speed = s.ball.holder === m.id ? LAGORI.holder : m.team === s.hitting ? LAGORI.hitter : LAGORI.seeker;
    m.x = clamp(m.x + dx * speed * dt, m.r, LAGORI.w - m.r);
    m.y = clamp(m.y + dy * speed * dt, m.r, LAGORI.h - m.r);
  }
  const hitters = Object.values(s.movers).filter((m) => m.team === s.hitting && !m.out);
  const seekers = Object.values(s.movers).filter((m) => m.team === seekTeam && !m.out);
  const putOut = (h: LagoriMover, how: string) => {
    h.out = true;
    if (h.carrying !== null) {
      const st = s.stones[h.carrying]!;
      st.x = h.x;
      st.y = h.y;
      h.carrying = null;
    }
    s.points[seekTeam] += 1;
    s.message = `${s.names[h.id]} is out (${how})`;
  };

  // Ball flight.
  if (!s.ball.holder && (s.ball.vx || s.ball.vy)) {
    const stepX = s.ball.vx * dt;
    const stepY = s.ball.vy * dt;
    s.ball.x += stepX;
    s.ball.y += stepY;
    s.ball.travelled += Math.hypot(stepX, stepY);
    const victim = hitters.find((h) => !h.out && touching(h, { x: s.ball.x, y: s.ball.y, r: 8 }));
    const outOfBounds = s.ball.x < 0 || s.ball.y < 0 || s.ball.x > LAGORI.w || s.ball.y > LAGORI.h;
    if (victim) putOut(victim, 'hit by the ball');
    if (victim || outOfBounds || s.ball.travelled >= LAGORI.ballRange) {
      s.ball.vx = 0;
      s.ball.vy = 0;
      s.ball.x = clamp(s.ball.x, 10, LAGORI.w - 10);
      s.ball.y = clamp(s.ball.y, 10, LAGORI.h - 10);
    }
  }
  // Pick up a resting ball.
  if (!s.ball.holder && !s.ball.vx && !s.ball.vy) {
    const grabber = seekers.find((m) => touching(m, { x: s.ball.x, y: s.ball.y, r: 9 }, 2));
    if (grabber) s.ball.holder = grabber.id;
  }
  if (s.ball.holder) {
    const h = s.movers[s.ball.holder]!;
    if (h.out || s.left.includes(h.id)) s.ball.holder = null;
    else {
      s.ball.x = h.x;
      s.ball.y = h.y;
      // Tag with the ball in hand.
      for (const t of hitters) if (!t.out && touching(h, t, 1)) putOut(t, 'tagged');
    }
  }
  // Hitters carry stones back, biggest first.
  for (const h of hitters) {
    if (h.out) continue;
    if (h.carrying === null) {
      const need = s.stones[s.stacked];
      if (need && !need.placed && !hitters.some((o) => o.carrying === need.i) && touching(h, { x: need.x, y: need.y, r: 14 }, 2)) h.carrying = need.i;
    } else {
      const st = s.stones[h.carrying]!;
      st.x = h.x;
      st.y = h.y;
      if (Math.hypot(h.x - LAGORI.cx, h.y - LAGORI.cy) < LAGORI.pileR) {
        st.placed = true;
        st.x = LAGORI.cx;
        st.y = LAGORI.cy;
        h.carrying = null;
        s.stacked += 1;
        s.message = `${s.stacked} of 7 stacked`;
      }
    }
  }
  const allOut = hitters.every((h) => h.out);
  const timeUp = now - s.playStart >= s.cfg.rebuildSeconds * 1000;
  if (s.stacked >= STONES || allOut || timeUp) {
    if (s.stacked >= STONES) {
      s.points[s.hitting] += 5;
      s.message = 'Lagori! The pile is rebuilt. +5';
    } else s.message = allOut ? 'Every hitter is out!' : 'Time! The pile wasn’t rebuilt';
    s.phase = 'result';
    s.phaseEnds = now + RESULT_MS;
  }
  return s;
}

