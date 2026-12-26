/**
 * A small blocklist for names, chat and custom prompts. Not a moderation system: just a floor, so obviously
 * abusive words don't show up by default. Staff deal with the rest.
 *
 * PARTS are blocked anywhere inside a word. Separate words are never joined up to look for them (“who reads” is
 * fine); only text spelled out letter by letter (“f u c k”, “fu_ck”) is put back together. WORDS are only blocked on their own, because
 * they also turn up inside real names and words (Harshit, Kshitij, Gandhi, Brandi).
 */
const PARTS = ['fuck', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut', 'bullshit', 'shithead', 'asshole', 'pornhub', 'xvideos', 'xhamster', 'xnxx', 'chutiya', 'chutya', 'madarchod', 'maderchod', 'madharchod', 'behenchod', 'bhenchod', 'behnchod', 'bhosdi', 'bhosadi', 'gaandu', 'lanjakodaka', 'lanjakodk', 'lanjakoduku', 'erripuku'];
const WORDS = ['shit', 'shitty', 'randi', 'gandu', 'gand', 'gaand', 'lund', 'lawda', 'lavda', 'lavde', 'lodu', 'chut', 'choot', 'jhaat', 'jhant', 'lanja', 'modda', 'puku', 'pooku', 'sulli', 'dengey', 'porn', 'sex', 'pussy', 'boobs', 'penis', 'vagina', 'cock', 'dildo', 'bastard'];

const PART_RE = new RegExp(PARTS.join('|'), 'gi');
const WORD_RE = new RegExp(`(?<!\\p{L})(?:${WORDS.join('|')})s?(?!\\p{L})`, 'giu');
const LOOKALIKE: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

const mask = (m: string) => m[0] + '*'.repeat(m.length - 1);
export const maskProfanity = (s: string) => s.replace(PART_RE, mask).replace(WORD_RE, mask);

export function containsProfanity(s: string): boolean {
  const plain = s.normalize('NFKC').toLowerCase();
  for (const t of [plain, plain.replace(/[013457@$!]/g, (c) => LOOKALIKE[c]!)]) {
    const words = t.split(/[^\p{L}]+/u).filter(Boolean);
    // Spelled out: a run of single letters (“s h i t”, “f.u.c.k”)…
    for (const run of t.matchAll(/(?<!\p{L})\p{L}(?:[^\p{L}]+\p{L}(?!\p{L})){2,}/gu)) words.push(run[0].replace(/[^\p{L}]/gu, ''));
    // …or bits of one or two letters stuck together without a space (“fu_ck”).
    for (const chunk of t.split(/\s+/)) {
      const bits = chunk.split(/[^\p{L}]+/u).filter(Boolean);
      if (bits.length > 1 && bits.every((x) => x.length <= 2)) words.push(bits.join(''));
    }
    if (words.some((w) => w.search(PART_RE) >= 0)) return true;
    // Repeated letters (“gaaandu”) count as one.
    if (words.some((w) => [w, w.replace(/(.)\1+/g, '$1')].some((x) => new RegExp(`^(?:${WORDS.join('|')})s?$`).test(x)))) return true;
  }
  return false;
}
