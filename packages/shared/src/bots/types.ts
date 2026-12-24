/**
 * Bot players.
 *
 * A bot brain is a pure function of what a person in that seat could see: it receives the same
 * redacted `view` the server would send to a player, never the real game state. The server
 * schedules the returned action after a human-like delay and applies it through the normal
 * `apply` path, so bots obey exactly the same rules and validation as everyone else.
 */
import type { Rng } from '../engine.js';

export interface BotWords {
  isWord(w: string): boolean;
  /** Any dictionary word starting with `prefix`, or null. */
  find(prefix: string, min: number, max: number, used: ReadonlySet<string>): string | null;
}

export interface BotCtx {
  id: string;
  // Views are game-specific shapes; each brain narrows its own.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  view: any;
  /** Hidden strength, 0 (very gentle) … 1 (very strong). Never sent to clients. */
  skill: number;
  /** Scratch memory that survives between turns (plain JSON; saved with the room). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mem: Record<string, any>;
  now: number;
  rng: Rng;
  words?: BotWords;
}

export interface BotPlan {
  /** null = do nothing, just think again after `delay`. */
  action: unknown;
  delay: number;
  /** A chat line to post when the action goes through. */
  say?: string;
}

export interface BotBrain {
  /** Identifies the decision in front of the bot; null when there's nothing to do. A changed key cancels a pending plan. */
  key(view: BotCtx['view'], id: string): string | null;
  plan(c: BotCtx): BotPlan | null;
  /** Called on every state change, so a bot can remember things that are only shown briefly. */
  observe?(c: BotCtx): void;
}

/** Bell-ish noise, roughly -1..1. */
export const noise = (rng: Rng) => rng.next() + rng.next() + rng.next() - 1.5;
export const chance = (rng: Rng, p: number) => rng.next() < p;
/**
 * A thinking pause around `base` ms, spread the way people's are: mostly near the middle, now and
 * then a snap decision, now and then a long hesitation. Quick reflexes (under 700 ms) only vary a little.
 */
export function think(rng: Rng, base = 1100): number {
  if (base < 700) return Math.round(base * (0.7 + rng.next() * 0.8));
  const mood = rng.next();
  if (mood < 0.1) return Math.round(Math.max(550, base * (0.4 + rng.next() * 0.25)));
  const wander = Math.exp(noise(rng) * 0.42);
  const ponder = mood > 0.88 ? 900 + rng.next() * Math.min(3200, base * 1.6) : 0;
  return Math.round(base * 1.15 * wander + ponder);
}

/** Pick the best-scoring option after blurring the scores; weaker bots blur more. */
export function pickBest<T>(rng: Rng, options: readonly { a: T; s: number }[], skill: number, spread: number): T {
  let best = options[0]!;
  let top = -Infinity;
  for (const o of options) {
    const s = o.s + noise(rng) * spread * (1 - skill) + rng.next() * 1e-3;
    if (s > top) {
      top = s;
      best = o;
    }
  }
  return best.a;
}
