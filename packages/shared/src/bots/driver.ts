import type { Rng } from '../engine.js';
import type { BotBrain, BotWords, Vary } from './types.js';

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

/** What bots answered in positions this player has shown them before: position → last few moves. */
export type BotPast = Record<string, string[]>;
const PAST_POSITIONS = 120;

/** Show the bot the latest view; it keeps, changes or drops its plan. */
export function consult(seat: BotSeat, brain: BotBrain, view: unknown, now: number, rng: Rng, words?: BotWords, past?: BotPast): void {
  const c: Parameters<BotBrain['plan']>[0] = { id: seat.id, view, skill: seat.skill, mem: seat.mem, now, rng, ...(words ? { words } : {}) };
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
  const pos = past && brain.position?.(view, seat.id);
  const vary: Vary | undefined = pos === undefined ? undefined : { avoid: new Set(past![pos]) };
  const p = brain.plan(vary ? { ...c, vary } : c);
  if (vary?.picked && pos !== undefined) {
    const was = past![pos] ?? [];
    delete past![pos]; // re-added at the end, so the oldest positions go first
    past![pos] = [vary.picked, ...was.filter((x) => x !== vary.picked)].slice(0, 2);
    for (const old of Object.keys(past!).slice(0, -PAST_POSITIONS)) delete past![old];
  }
  seat.action = p?.action ?? null;
  seat.say = p?.say ?? null;
  seat.due = p ? now + Math.max(50, Math.min((p.action as { type?: string } | null)?.type === 'word' ? p.delay : paced(seat, p.delay, view, now, rng), 180_000)) : null;
}

/**
 * Each bot has its own tempo, drifting a little through the game, so two bots never tick along
 * together. It only ever adds time (some delays wait for an
 * animation), never so much that it runs into the turn clock. Typing speed is left alone.
 */
function paced(seat: BotSeat, delay: number, view: unknown, now: number, rng: Rng): number {
  if (delay < 700 || delay > 9000) return delay;
  const was = typeof seat.mem._tempo === 'number' ? seat.mem._tempo : 1 + rng.next() * 0.3;
  const tempo = Math.min(1.35, Math.max(1, was + (rng.next() - 0.5) * 0.12));
  seat.mem._tempo = tempo;
  const clock = (view as { deadline?: number | null } | null)?.deadline;
  const most = typeof clock === 'number' ? Math.max(400, (clock - now) * 0.7) : Infinity;
  return Math.min(Math.max(700, delay * tempo), most);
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
