/**
 * Helpers for real-time arena games (Kabaddi, Kho Kho, Lagori).
 *
 * Model: the server owns every position. Clients send the direction they're holding
 * ({dx, dy} in -1..1) whenever it changes; the server integrates movement at a fixed
 * tick (≈15 Hz), resolves contacts, and broadcasts state. Clients interpolate between
 * snapshots for smooth rendering. Because input is "held direction", a late or dropped
 * packet only delays a change of direction — it can't teleport anyone.
 */

import { z } from 'zod';

export const TICK_MS = 66;
export const MAX_DT = 0.12; // seconds — clamp after a stall so nobody jumps across the court

export interface Mover {
  id: string;
  x: number;
  y: number;
  r: number;
  speed: number;
  dx: number;
  dy: number;
}

export const inputSchema = z.object({ type: z.literal('input'), dx: z.number().min(-1).max(1), dy: z.number().min(-1).max(1) });

/** Normalise a held direction so diagonals aren't faster. */
export function normDir(dx: number, dy: number): [number, number] {
  const l = Math.hypot(dx, dy);
  return l > 1 ? [dx / l, dy / l] : [dx, dy];
}

export function step(m: Mover, dt: number, bounds: { x0: number; y0: number; x1: number; y1: number }) {
  const [dx, dy] = normDir(m.dx, m.dy);
  m.x = Math.min(bounds.x1 - m.r, Math.max(bounds.x0 + m.r, m.x + dx * m.speed * dt));
  m.y = Math.min(bounds.y1 - m.r, Math.max(bounds.y0 + m.r, m.y + dy * m.speed * dt));
}

export const touching = (a: { x: number; y: number; r: number }, b: { x: number; y: number; r: number }, slack = 0) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + slack;

export const dtOf = (now: number, last: number) => Math.min(MAX_DT, Math.max(0, (now - last) / 1000));

export const round1 = (n: number) => Math.round(n * 10) / 10;
