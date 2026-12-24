import type { Rng } from '../engine.js';
import type { BotBrain, BotWords } from './types.js';

/** One bot's seat in a game: what it's about to do, and when. Plain JSON so it survives restarts. */
export interface BotSeat {
  id: string;
  skill: number;
  mem: Record<string, unknown>;
  key: string | null;
  due: number | null;
  action: unknown;
  say: string | null;
  /** Moves refused in a row for the current decision. */
  fails: number;
}

export const newSeat = (id: string, skill: number): BotSeat => ({ id, skill, mem: {}, key: null, due: null, action: null, say: null, fails: 0 });

/** Show the bot the latest view; it keeps, changes or drops its plan. */
export function consult(seat: BotSeat, brain: BotBrain, view: unknown, now: number, rng: Rng, words?: BotWords): void {
  const c = { id: seat.id, view, skill: seat.skill, mem: seat.mem, now, rng, ...(words ? { words } : {}) };
  brain.observe?.(c);
  const key = brain.key(view, seat.id);
  if (key === null) {
    seat.key = null;
    seat.due = null;
    return;
  }
  if (key === seat.key && (seat.due !== null || seat.fails >= 5)) return;
  if (key !== seat.key) seat.fails = 0;
  seat.key = key;
  const p = brain.plan(c);
  seat.action = p?.action ?? null;
  seat.say = p?.say ?? null;
  seat.due = p ? now + Math.max(50, Math.min(p.delay, 180_000)) : null;
}

/** Run a due plan. `apply` returns false when the game refused the move. */
export function fire(seat: BotSeat, apply: (action: unknown) => boolean): { say: string | null } {
  const { action, say } = seat;
  seat.due = null;
  seat.action = null;
  seat.say = null;
  if (action === null) return { say: null };
  if (apply(action)) {
    seat.fails = 0;
    return { say };
  }
  seat.fails += 1;
  return { say: null };
}
