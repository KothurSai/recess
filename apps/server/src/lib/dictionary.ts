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
