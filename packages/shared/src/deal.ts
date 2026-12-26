import type { GameContext } from './engine.js';

/** What the people at a table have already been given in this game, across rematches and rooms. */
export interface Seen {
  /** How many of their items came after this one (0 = the latest), or undefined if nobody has had it. */
  ago(key: string): number | undefined;
  mark(keys: string[]): void;
}

/** A short, stable stand-in for a question or word, so memories stay small. */
export function contentKey(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x1b873593;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36) + ((b >>> 0) % 1296).toString(36);
}

/**
 * Give out `n` items nobody at the table has had yet. When there aren't enough left, the ones they saw longest ago
 * come back first (a little shuffled, so the second time round isn't in the same order).
 */
export function deal<T>(ctx: Pick<GameContext, 'rng' | 'seen'>, items: readonly T[], n = 1, text: (item: T) => string = String): T[] {
  if (!ctx.seen) return n === 1 ? [ctx.rng.pick(items)] : ctx.rng.shuffle(items).slice(0, n);
  const seen = ctx.seen;
  const rows = ctx.rng.shuffle(items).map((item) => ({ item, ago: seen.ago(contentKey(text(item))) }));
  const out = rows.filter((r) => r.ago === undefined).slice(0, n);
  if (out.length < n) {
    const old = rows.filter((r) => r.ago !== undefined).sort((a, b) => b.ago! - a.ago!);
    const need = n - out.length;
    out.push(...ctx.rng.shuffle(old.slice(0, Math.max(need, Math.ceil(old.length / 4)))).slice(0, need));
  }
  seen.mark(out.map((r) => contentKey(text(r.item))));
  return out.map((r) => r.item);
}

/** `deal` for one item, in the shape of `rng.pick`. */
export const dealer = (ctx: Pick<GameContext, 'rng' | 'seen'>) => <T>(items: readonly T[]): T => deal(ctx, items)[0]!;

const KEEP = 900;
/** One person's memory of a game: keys, latest last. */
export type SeenList = string[];
export const remember = (list: SeenList, keys: string[]): SeenList => {
  const fresh = new Set(keys);
  return [...list.filter((k) => !fresh.has(k)), ...fresh].slice(-KEEP);
};

/** The combined memory of everyone at the table: something one of them has had counts as seen. */
export function seenBy(lists: Map<string, SeenList>, ids: string[], onMark?: () => void): Seen {
  let at: Map<string, number> | null = null;
  return {
    ago(key) {
      if (!at) {
        at = new Map();
        for (const id of ids) {
          const l = lists.get(id) ?? [];
          l.forEach((k, i) => at!.set(k, Math.min(at!.get(k) ?? Infinity, l.length - 1 - i)));
        }
      }
      return at.get(key);
    },
    mark(keys) {
      at = null;
      for (const id of ids) lists.set(id, remember(lists.get(id) ?? [], keys));
      onMark?.();
    },
  };
}
