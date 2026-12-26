/**
 * Minimal deterministic 2D physics for shot-based games (Carrom, Goli, Lagori throws).
 * Discs on a rectangular table with rolling friction, elastic disc–disc collisions,
 * restitution off the rails and optional pockets. A shot is simulated on the server to rest;
 * clients just replay the recorded frames, so every screen shows the same result.
 */

export interface Disc {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m: number;
  /** Removed from play (pocketed / knocked out). */
  out?: boolean;
}

export interface Pocket { x: number; y: number; r: number }

export interface Table {
  w: number;
  h: number;
  /** Rolling deceleration in units/s². */
  friction: number;
  /** Rail bounce (0..1). Set `walls: false` for open ground. */
  rail: number;
  walls: boolean;
  disc: number; // disc–disc restitution
  pockets: Pocket[];
}

export interface ShotResult {
  discs: Disc[];
  /** Disc ids in the order they were pocketed. */
  pocketed: string[];
  /** First disc the moving cue disc touched (null if none). */
  firstContact: string | null;
  /**
   * How each disc that moved got there: [idIndex, then t(ms), x, y, speed for every point where it was hit,
   * bounced, fell in or stopped]. Read with `trackAt`.
   */
  tracks: number[][];
  /** Every knock worth hearing: [t(ms), speed]. */
  hits: [number, number][];
  ids: string[];
  durationMs: number;
}

const DT = 1 / 240;
const MAX_SECONDS = 9;
const REST = 4; // speed below which a disc stops (units/s)

/** Simulate until everything is at rest. Pure: input discs are not mutated. */
export function simulate(input: Disc[], table: Table, cueId: string | null): ShotResult {
  const discs = input.map((d) => ({ ...d }));
  const ids = discs.map((d) => d.id);
  const pocketed: string[] = [];
  let firstContact: string | null = null;
  const paths = new Map<Disc, number[]>();
  const hits: [number, number][] = [];
  const turned = new Set<Disc>();
  const ms = (n: number) => Math.round(n * DT * 1000);
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const point = (d: Disc, at: number) => [ms(at), r1(d.x), r1(d.y), Math.round(Math.hypot(d.vx, d.vy))];
  discs.forEach((d, i) => { if (d.vx || d.vy) paths.set(d, [i, ...point(d, 0)]); });
  const maxSteps = Math.round(MAX_SECONDS / DT);
  let step = 0;
  const live = () => discs.filter((d) => !d.out);

  for (; step < maxSteps; step++) {
    const moving = live().filter((d) => d.vx !== 0 || d.vy !== 0);
    if (!moving.length) break;

    // Integrate with friction.
    for (const d of moving) {
      const sp = Math.hypot(d.vx, d.vy);
      const ns = sp - table.friction * DT;
      if (ns <= REST) {
        d.vx = 0;
        d.vy = 0;
        turned.add(d);
        continue;
      }
      d.vx *= ns / sp;
      d.vy *= ns / sp;
      d.x += d.vx * DT;
      d.y += d.vy * DT;
    }

    // Pockets: a disc whose centre enters a pocket falls in.
    for (const d of live()) {
      for (const p of table.pockets) {
        if (Math.hypot(d.x - p.x, d.y - p.y) < p.r) {
          d.out = true;
          d.vx = 0;
          d.vy = 0;
          d.x = p.x;
          d.y = p.y;
          pocketed.push(d.id);
          turned.add(d);
          break;
        }
      }
    }

    // Rails.
    if (table.walls) {
      for (const d of live()) {
        const { vx, vy } = d;
        if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * table.rail; }
        if (d.x > table.w - d.r) { d.x = table.w - d.r; d.vx = -Math.abs(d.vx) * table.rail; }
        if (d.y < d.r) { d.y = d.r; d.vy = Math.abs(d.vy) * table.rail; }
        if (d.y > table.h - d.r) { d.y = table.h - d.r; d.vy = -Math.abs(d.vy) * table.rail; }
        if (vx !== d.vx || vy !== d.vy) {
          turned.add(d);
          if (Math.hypot(vx, vy) > 250) hits.push([ms(step + 1), Math.round(Math.hypot(vx, vy) * 0.6)]);
        }
      }
    }

    // Disc–disc collisions (impulse along the normal).
    const L = live();
    for (let i = 0; i < L.length; i++) {
      for (let j = i + 1; j < L.length; j++) {
        const a = L[i]!;
        const b = L[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = a.r + b.r;
        if (dist >= min || dist === 0) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        // Still until now: its path starts here.
        for (const [i2, d] of [[i, a], [j, b]] as const) if (!paths.has(d)) paths.set(d, [discs.indexOf(L[i2]!), ms(step), r1(d.x), r1(d.y), 0]);
        // Separate overlap proportionally to inverse mass.
        const overlap = min - dist;
        const ia = 1 / a.m;
        const ib = 1 / b.m;
        a.x -= nx * overlap * (ia / (ia + ib));
        a.y -= ny * overlap * (ia / (ia + ib));
        b.x += nx * overlap * (ib / (ia + ib));
        b.y += ny * overlap * (ib / (ia + ib));
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel >= 0) continue;
        if (firstContact === null && cueId) {
          if (a.id === cueId) firstContact = b.id;
          else if (b.id === cueId) firstContact = a.id;
        }
        // Discs rolling along together touch at every step; only real knocks bend a path noticeably.
        if (-rel > 12 || !a.vx && !a.vy || !b.vx && !b.vy) turned.add(a).add(b);
        if (-rel > 40) hits.push([ms(step + 1), Math.round(-rel)]);
        const jImp = (-(1 + table.disc) * rel) / (ia + ib);
        a.vx -= jImp * ia * nx;
        a.vy -= jImp * ia * ny;
        b.vx += jImp * ib * nx;
        b.vy += jImp * ib * ny;
      }
    }

    for (const d of turned) paths.get(d)?.push(...point(d, step + 1));
    turned.clear();
  }
  // End every path exactly where its disc is (nudged a hair by a neighbour, or out of time and still rolling).
  for (const [d, p] of paths) if (p.at(-3) !== r1(d.x) || p.at(-2) !== r1(d.y) || p.length < 9) p.push(ms(step), r1(d.x), r1(d.y), 0);
  // One knock per moment is plenty.
  const heard = hits.filter((h, i) => i === 0 || h[0] - hits[i - 1]![0] > 25).slice(0, 24);
  return { discs, pocketed, firstContact, tracks: [...paths.values()], hits: heard, ids, durationMs: ms(step) };
}

/**
 * Where a disc is `t` ms into a shot, from its track (see ShotResult.tracks). Between two points it rolls in a
 * straight line and slows down with the table's friction, so the motion is smooth at any frame rate.
 */
export function trackAt(track: readonly number[], t: number, friction: number): [number, number] {
  const last = track.length - 4;
  if (t <= track[1]!) return [track[2]!, track[3]!];
  if (t >= track[last]!) return [track[last + 1]!, track[last + 2]!];
  let i = 1;
  while (track[i + 4]! <= t) i += 4;
  const span = (track[i + 4]! - track[i]!) / 1000;
  const at = (t - track[i]!) / 1000;
  const v = track[i + 3]!;
  // Distance rolled so far, as a share of the whole stretch.
  const roll = (s: number) => { const q = Math.min(s, v / friction); return v * q - (friction * q * q) / 2; };
  const whole = roll(span);
  const k = whole > 0 ? Math.min(1, roll(at) / whole) : at / span;
  return [track[i + 1]! + (track[i + 5]! - track[i + 1]!) * k, track[i + 2]! + (track[i + 6]! - track[i + 2]!) * k];
}

/** Other people's shots start with the striker sliding into place (ms) and being drawn back (ms). */
export const SHOT_SLIDE_MS = 700;
export const SHOT_AIM_MS = 550;
export const SHOT_INTRO_MS = SHOT_SLIDE_MS + SHOT_AIM_MS;

/** Velocity from aim angle (radians, 0 = +x, π/2 = +y) and power 0..1. */
export const shotVelocity = (angle: number, power: number, maxSpeed: number) => ({ vx: Math.cos(angle) * power * maxSpeed, vy: Math.sin(angle) * power * maxSpeed });

/** Gaussian noise via Box–Muller using a uniform source. */
export function gaussian(next: () => number, sigma: number): number {
  const u = Math.max(1e-9, next());
  const v = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sigma;
}
