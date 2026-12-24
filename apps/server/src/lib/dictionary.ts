import { createRequire } from 'node:module';

/**
 * English word list for Word Chain validation (~275k words, MIT-licensed
 * `an-array-of-english-words`). Loaded lazily once and kept server-side only.
 */
let words: Set<string> | null = null;

export function loadDictionary(): Set<string> {
  if (words) return words;
  const require = createRequire(import.meta.url);
  const list = require('an-array-of-english-words') as string[];
  words = new Set(list.filter((w) => /^[a-z]+$/.test(w)));
  return words;
}

export const isWord = (w: string) => loadDictionary().has(w.toLowerCase());

let byPrefix: Map<string, string[]> | null = null;

/** Word lookups for bots: the shared dictionary, bucketed by first letter on first use. */
export const botWords = {
  isWord,
  find(prefix: string, min: number, max: number, used: ReadonlySet<string>): string | null {
    if (!byPrefix) {
      byPrefix = new Map();
      for (const w of loadDictionary()) {
        const l = byPrefix.get(w[0]!);
        if (l) l.push(w);
        else byPrefix.set(w[0]!, [w]);
      }
    }
    const pool = byPrefix.get(prefix[0]!) ?? [];
    const from = Math.floor(Math.random() * pool.length);
    for (let i = 0; i < pool.length; i++) {
      const w = pool[(from + i) % pool.length]!;
      if (w.startsWith(prefix) && w.length >= min && w.length <= max && !used.has(w)) return w;
    }
    return null;
  },
};
