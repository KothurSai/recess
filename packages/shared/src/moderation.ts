/**
 * A small blocklist for names, chat and custom prompts. Not a moderation system: just a floor, so obviously
 * abusive words don't show up by default. Staff deal with the rest.
 *
 * PARTS are blocked wherever they appear, spaced out or not. WORDS are only blocked on their own, because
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
    const letters = t.replace(/[^a-z]/g, '');
    if (letters.search(PART_RE) >= 0) return true;
    const words = t.split(/[^\p{L}]+/u).filter(Boolean);
    // “s h i t” and “gaaandu”: put single letters back together, and squeeze repeats.
    if (words.length > 1 && words.every((w) => w.length === 1)) words.push(words.join(''));
    if (words.some((w) => [w, w.replace(/(.)\1+/g, '$1')].some((x) => new RegExp(`^(?:${WORDS.join('|')})s?$`).test(x)))) return true;
  }
  return false;
}
