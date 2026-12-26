import { describe, expect, it } from 'vitest';
import { contentKey, deal, remember, seenBy, type SeenList } from './deal.js';
import { seededRng, type GameContext, type GameModule } from './engine.js';
import { CHARADES_PACKS } from './data/charades.js';
import { FACTS, factAnswer, hasClues } from './data/bots.js';
import { DRAWING_WORDS, HANGMAN_CATEGORIES, TWENTY_Q_SECRETS, WHISPER_STARTERS } from './data/packs.js';
import { TRUTH_OR_DARE_PACKS } from './data/truthordare.js';
import { RACE_PASSAGES, WORDLE_ANSWERS } from './data/typing.js';
import { WYR_PACKS } from './data/wyr.js';
import { containsProfanity } from './moderation.js';
import { GAME_MODULES } from './registry.js';

const table = (ids: string[], lists = new Map<string, SeenList>()) => ({ rng: seededRng(7), seen: seenBy(lists, ids) });
const flat = (o: object): string[] => Object.values(o).flatMap((v) => (typeof v === 'string' ? [v] : Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : v && typeof v === 'object' ? flat(v) : []));

describe('dealing questions', () => {
  it('goes through everything before anything comes back, oldest first', () => {
    const items = Array.from({ length: 40 }, (_, i) => `q${i}`);
    const t = table(['a']);
    const first = Array.from({ length: 10 }, () => deal(t, items, 4)).flat();
    expect(new Set(first).size).toBe(40);
    const again = deal(t, items, 4);
    // Second time round: from the quarter they saw longest ago.
    for (const q of again) expect(first.indexOf(q)).toBeLessThan(10);
  });

  it('counts what anyone at the table has had, and survives being saved', () => {
    const lists = new Map<string, SeenList>();
    const items = Array.from({ length: 20 }, (_, i) => `q${i}`);
    const a = deal(table(['a'], lists), items, 8);
    const b = deal(table(['b'], lists), items, 8);
    const saved = new Map([...lists].map(([k, v]) => [k, v.join(' ').split(' ')]));
    const together = deal(table(['a', 'b'], saved), items, 20 - new Set([...a, ...b]).size);
    expect(together.some((q) => a.includes(q) || b.includes(q))).toBe(false);
  });

  it('keeps memories short and in order', () => {
    expect(remember(['x', 'y', 'z'], ['x'])).toEqual(['y', 'z', 'x']);
    expect(remember(Array.from({ length: 2000 }, (_, i) => `k${i}`), ['new']).length).toBeLessThanOrEqual(900);
  });

  it('never confuses two items of the same game', () => {
    const packs = [WYR_PACKS, TRUTH_OR_DARE_PACKS, CHARADES_PACKS, HANGMAN_CATEGORIES, TWENTY_Q_SECRETS, DRAWING_WORDS, { w: WORDLE_ANSWERS }, { p: RACE_PASSAGES }, { s: WHISPER_STARTERS }];
    for (const p of packs) {
      const all = [...new Set(p === WYR_PACKS ? Object.values(WYR_PACKS).flatMap((x) => x.prompts.map((q) => q.join('|'))) : flat(p))];
      expect(new Set(all.map(contentKey)).size).toBe(all.length);
    }
  });
});

describe('question sets', () => {
  /** What the table is given in one game, read from the finished or fresh state. */
  const given: Record<string, (s: never) => string[]> = {
    'would-you-rather': (s: { rounds: { a: string; b: string }[] }) => s.rounds.map((r) => JSON.stringify([r.a, r.b])),
    'type-racer': (s: { passage: string }) => [s.passage],
    'wordle-race': (s: { secrets: string[] }) => s.secrets,
  } as never;
  it.each(Object.keys(given))('%s: 15 games in a row without a repeat', (id) => {
    const mod = GAME_MODULES[id] as GameModule<unknown, unknown, unknown>;
    const lists = new Map<string, SeenList>();
    const all: string[] = [];
    for (let g = 0; g < 15; g++) {
      const ctx = { rng: seededRng(g), now: 1000, seen: seenBy(lists, ['a', 'b']), services: { isWord: () => true } } as GameContext;
      all.push(...given[id]!(mod.init([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], mod.defaultConfig, ctx) as never));
    }
    expect(all.length).toBeGreaterThanOrEqual(15);
    expect(new Set(all).size).toBe(all.length);
  });

  it('every pack is big enough for 15 games at the usual settings', () => {
    for (const p of Object.values(WYR_PACKS)) expect(p.prompts.length).toBeGreaterThanOrEqual(6 * 15);
    // Two turns each: 15 games for three people who only ever pick truth (or dare), or six who mix them.
    for (const p of Object.values(TRUTH_OR_DARE_PACKS)) for (const l of [p.truths, p.dares]) expect(l.length).toBeGreaterThanOrEqual(2 * 3 * 15);
    // One turn each with a skip, three people always on the same pack.
    for (const p of Object.values(CHARADES_PACKS)) expect(p.prompts.length).toBeGreaterThanOrEqual(3 * 2 * 15);
    for (const c of Object.values(HANGMAN_CATEGORIES)) expect(c.words.length).toBeGreaterThanOrEqual(3 * 15);
    expect(flat(TWENTY_Q_SECRETS).length).toBeGreaterThanOrEqual(6 * 15);
    // Two drawings each, three words to choose from: six people.
    expect(new Set(flat(DRAWING_WORDS)).size).toBeGreaterThanOrEqual(2 * 3 * 6 * 15);
    expect(RACE_PASSAGES.length).toBeGreaterThanOrEqual(45);
    expect(WHISPER_STARTERS.length).toBeGreaterThanOrEqual(3 * 15);
  });

  it('is clean, has no doubles and fits on the board', () => {
    const lists: (readonly string[])[] = [
      ...Object.values(WYR_PACKS).map((p) => p.prompts.map((q) => q.join('|'))),
      ...Object.values(TRUTH_OR_DARE_PACKS).flatMap((p) => [p.truths, p.dares]),
      ...Object.values(CHARADES_PACKS).map((p) => p.prompts), ...Object.values(HANGMAN_CATEGORIES).map((c) => c.words),
      flat(DRAWING_WORDS), flat(TWENTY_Q_SECRETS), RACE_PASSAGES, WHISPER_STARTERS,
    ];
    for (const l of lists) {
      expect(l.filter((x, i) => l.indexOf(x) !== i)).toEqual([]);
      expect(l.filter((x) => containsProfanity(x))).toEqual([]);
    }
    for (const w of flat(HANGMAN_CATEGORIES).filter((x) => x !== x.toLowerCase() ? false : true)) expect(w).toMatch(/^[a-z ]{3,24}$/);
    for (const w of flat(DRAWING_WORDS)) expect(w).toMatch(/^[a-z -]{2,24}$/);
    for (const w of WHISPER_STARTERS) expect(w.length).toBeLessThanOrEqual(140);
  });

  it('bots only act out prompts they have clues for, in every pack', () => {
    for (const p of Object.values(CHARADES_PACKS)) expect(p.prompts.filter(hasClues).length).toBeGreaterThanOrEqual(25);
  });

  it('every fact is about a secret that exists', () => {
    const names = new Set(flat(TWENTY_Q_SECRETS).map((s) => s.replace(/^(a|an|the) /, '').replace(/ /g, '_')));
    for (const f of FACTS) for (const n of [...f.yes.split(' '), ...(f.some?.split(' ') ?? [])]) expect(names.has(n), `${f.q} ${n}`).toBe(true);
    for (const s of flat(TWENTY_Q_SECRETS)) expect(FACTS.filter((f) => factAnswer(f, s) === 'yes').length, s).toBeGreaterThanOrEqual(2);
  });
});
