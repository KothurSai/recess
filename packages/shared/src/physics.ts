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
  /** Frames for replay: [t(ms), ...[idIndex, x, y] for discs that moved]. Integers. */
  frames: number[][];
  ids: string[];
  durationMs: number;
}

const DT = 1 / 240;
const FRAME_EVERY = 12; // 20 fps of replay
const MAX_SECONDS = 9;
const REST = 4; // speed below which a disc stops (units/s)

/** Simulate until everything is at rest. Pure: input discs are not mutated. */
export function simulate(input: Disc[], table: Table, cueId: string | null): ShotResult {
  const discs = input.map((d) => ({ ...d }));
  const ids = discs.map((d) => d.id);
  const pocketed: string[] = [];
  let firstContact: string | null = null;
  const frames: number[][] = [];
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
          break;
        }
      }
    }

    // Rails.
    if (table.walls) {
      for (const d of live()) {
        if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * table.rail; }
        if (d.x > table.w - d.r) { d.x = table.w - d.r; d.vx = -Math.abs(d.vx) * table.rail; }
        if (d.y < d.r) { d.y = d.r; d.vy = Math.abs(d.vy) * table.rail; }
        if (d.y > table.h - d.r) { d.y = table.h - d.r; d.vy = -Math.abs(d.vy) * table.rail; }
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
        const jImp = (-(1 + table.disc) * rel) / (ia + ib);
        a.vx -= jImp * ia * nx;
        a.vy -= jImp * ia * ny;
        b.vx += jImp * ib * nx;
        b.vy += jImp * ib * ny;
      }
    }

    if (step % FRAME_EVERY === 0) frames.push(frameOf(step, discs, input));
  }
  frames.push(frameOf(step, discs, input));
  // Only keep moving discs in frames (drop columns that never changed).
  return { discs, pocketed, firstContact, frames: compact(frames, ids.length), ids, durationMs: Math.round(step * DT * 1000) };
}

function frameOf(step: number, discs: Disc[], _start: Disc[]): number[] {
  const f = [Math.round(step * DT * 1000)];
  discs.forEach((d, i) => f.push(i, Math.round(d.x), Math.round(d.y)));
  return f;
}

/** Remove discs whose position never changes across all frames, to keep payloads small. */
function compact(frames: number[][], n: number): number[][] {
  if (frames.length < 2) return frames;
  const first = frames[0]!;
  const moved = new Set<number>();
  for (const f of frames)
    for (let k = 0; k < n; k++) if (f[1 + k * 3 + 1] !== first[1 + k * 3 + 1] || f[1 + k * 3 + 2] !== first[1 + k * 3 + 2]) moved.add(k);
  return frames.map((f) => {
    const out = [f[0]!];
    for (const k of moved) out.push(k, f[1 + k * 3 + 1]!, f[1 + k * 3 + 2]!);
    return out;
  });
}

/** Velocity from aim angle (radians, 0 = +x, π/2 = +y) and power 0..1. */
export const shotVelocity = (angle: number, power: number, maxSpeed: number) => ({ vx: Math.cos(angle) * power * maxSpeed, vy: Math.sin(angle) * power * maxSpeed });

/** Gaussian noise via Box–Muller using a uniform source. */
export function gaussian(next: () => number, sigma: number): number {
  const u = Math.max(1e-9, next());
  const v = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * sigma;
}
