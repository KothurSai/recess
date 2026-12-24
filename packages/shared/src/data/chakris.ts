import type { Rarity } from '../economy.js';

/**
 * Chakris: the spinning discs that came free in a packet of chips. Four finishes for every game.
 * Packets are only ever earned by playing (never sold), the odds are shown to players, and a
 * packet never holds a disc you already have.
 */
export const CHAKRI_FINISHES: readonly { n: 1 | 2 | 3 | 4; name: string; rarity: Rarity; odds: number }[] = [
  { n: 1, name: 'Classic', rarity: 'common', odds: 62 },
  { n: 2, name: 'Midnight', rarity: 'rare', odds: 25 },
  { n: 3, name: 'Prism', rarity: 'epic', odds: 10 },
  { n: 4, name: 'Golden', rarity: 'legendary', odds: 3 },
];
/** Playing fills the next packet, crunch by crunch. */
export const PACKET = { size: 4, play: 1, win: 2, firstWinOfDay: 2, setBonus: 100, headStart: 2, allFoundCoins: 40 } as const;

export const chakriId = (game: string, n: number) => `chakri-${game}-${n}`;
export function parseChakri(id: string): { game: string; n: number } | null {
  const m = /^chakri-(.+)-([1-4])$/.exec(id);
  return m ? { game: m[1]!, n: Number(m[2]) } : null;
}

/**
 * What's in the packet. The finish is rolled first (odds above), then the game; games you play
 * turn up three times as often. If every disc of that finish is found, the nearest other finish is used.
 */
export function drawChakri(owned: ReadonlySet<string>, games: readonly string[], played: ReadonlySet<string>, rnd: () => number): string | null {
  let roll = rnd() * 100;
  let k = CHAKRI_FINISHES.findIndex((f) => (roll -= f.odds) < 0);
  if (k < 0) k = 0;
  const order = [k, k - 1, k + 1, k - 2, k + 2, k - 3, k + 3].filter((i) => i >= 0 && i < CHAKRI_FINISHES.length);
  for (const i of order) {
    const n = CHAKRI_FINISHES[i]!.n;
    const left = games.filter((g) => !owned.has(chakriId(g, n)));
    if (!left.length) continue;
    const pool = left.flatMap((g) => (played.has(g) ? [g, g, g] : [g]));
    return chakriId(pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))]!, n);
  }
  return null;
}
