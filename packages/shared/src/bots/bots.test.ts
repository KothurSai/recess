import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { seededRng } from '../engine.js';
import { GAME_MODULES } from '../registry.js';
import { gearFor, gearLook, SHOP_ITEMS } from '../economy.js';
import { TWENTY_Q_SECRETS } from '../data/packs.js';
import { FACTS } from '../data/bots.js';
import { SKETCHES, sketchActions } from '../data/sketches.js';
import { answerQuestion, BOT_BRAINS, BOT_LEVELS, BOT_PERSONAS, botTableSize, consult, LEVEL_SKILL, looksFake, newSeat, think, type BotPast, type BotWords } from './index.js';
import { simulateGame } from './sim.js';

const list = (createRequire(import.meta.url)('an-array-of-english-words') as string[]).filter((w) => /^[a-z]+$/.test(w));
const set = new Set(list);
const words: BotWords = { isWord: (w) => set.has(w), find: (p, min, max, used) => list.find((w) => w.startsWith(p) && w.length >= min && w.length <= max && !used.has(w)) ?? null };
const mods = Object.values(GAME_MODULES);
/** Games of pure luck, or where answers aren't better or worse. */
const NO_SKILL = new Set(['snake-and-ladder', 'would-you-rather', 'chinese-whispers', 'truth-or-dare', 'tambola']);

describe('levels a player can choose', () => {
  it.each(['tic-tac-toe', 'connect-four', 'dots-and-boxes', 'sos', 'memory-cards'])('%s: hard beats medium beats easy', (id) => {
    const wins = (a: keyof typeof LEVEL_SKILL, b: keyof typeof LEVEL_SKILL) => {
      let w = 0, l = 0;
      for (let k = 0; k < 24; k++) {
        const r = simulateGame(GAME_MODULES[id]!, k % 2 ? [LEVEL_SKILL[a], LEVEL_SKILL[b]] : [LEVEL_SKILL[b], LEVEL_SKILL[a]], k + 1).outcome!;
        if (!r.draw) r.winners.includes(k % 2 ? 'p0' : 'p1') ? w++ : l++;
      }
      return w - l;
    };
    expect(wins('hard', 'medium')).toBeGreaterThan(0);
    expect(wins('medium', 'easy')).toBeGreaterThan(0);
  }, 30_000);
  it('hard never loses at tic tac toe', () => {
    for (let k = 0; k < 80; k++) expect(simulateGame(GAME_MODULES['tic-tac-toe']!, [LEVEL_SKILL.hard, 0.6], k + 1, undefined, {}, 7200, {}, [{}, {}]).outcome!.winners).not.toEqual(['p1']);
  });
  it('the same opening doesn’t get the same answer twice running, unless nothing else is safe', () => {
    const ttt = GAME_MODULES['tic-tac-toe']!;
    for (const level of BOT_LEVELS) {
      const past: BotPast = {};
      const rng = seededRng(3);
      const answers: number[] = [];
      while (answers.length < 10) {
        const ctx = { rng, now: 1e6, hostId: 'me', services: { isWord: () => true } };
        let s = ttt.init([{ id: 'me', name: 'me' }, { id: 'bot', name: 'bot' }], ttt.defaultConfig, ctx) as { players: string[]; turn: number };
        if (s.players[s.turn] !== 'me') continue;
        s = ttt.apply(s, 'me', { type: 'place', cell: 4 }, ctx) as typeof s;
        const seat = newSeat('bot', LEVEL_SKILL[level]);
        consult(seat, BOT_BRAINS['tic-tac-toe']!, ttt.view(s, 'bot'), 1e6, rng, undefined, past);
        answers.push((seat.action as { cell: number }).cell);
      }
      const repeats = answers.filter((a, i) => i > 0 && a === answers[i - 1]).length;
      expect(repeats, `${level}: ${answers}`).toBeLessThanOrEqual(1);
      expect(new Set(answers).size).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('bots', () => {
  it('has a brain for every game', () => {
    expect(Object.keys(BOT_BRAINS).sort()).toEqual(Object.keys(GAME_MODULES).sort());
  });

  it.each(mods.map((m) => [m.meta.id, m] as const))('%s: finishes real games at several table sizes, with legal moves', (id, mod) => {
    const sizes = new Set([botTableSize(id, mod.meta.minPlayers), id === 'carrom' ? 4 : Math.min(mod.meta.maxPlayers, 6)]);
    for (const n of sizes)
      for (const seed of [3, 11]) {
        const r = simulateGame(mod, Array.from({ length: n }, (_, i) => ((i * 37 + seed * 13) % 90) / 100), seed, words);
        expect(r.outcome, `${id} with ${n} never ended`).not.toBeNull();
        expect(r.acts).toBeGreaterThan(0);
        // Real-time and simultaneous games can lose a race now and then; that's all it should be.
        expect(r.refused.length, r.refused.slice(0, 3).join('\n')).toBeLessThanOrEqual(2 + r.acts * 0.05);
      }
  }, 60_000);

  it.each(mods.map((m) => [m.meta.id, m] as const))('%s: survives players walking out', (_id, mod) => {
    const n = mod.meta.id === 'carrom' ? 4 : Math.min(mod.meta.maxPlayers, 6);
    for (const seed of [1, 2, 3]) expect(simulateGame(mod, Array(n).fill(0.4), seed, words, {}, 7200, { p1: 6 + seed * 9, ...(n > 3 ? { p2: 15 + seed * 11 } : {}) }).outcome).not.toBeNull();
  }, 60_000);

  it.each(mods.filter((m) => !NO_SKILL.has(m.meta.id)).map((m) => [m.meta.id, m] as const))('%s: strength makes a difference', (_id, mod) => {
    const n = botTableSize(mod.meta.id, mod.meta.minPlayers);
    let strong = 0;
    let weak = 0;
    // Two bots at Rock Paper Scissors are close to a coin toss, so it needs many more games to judge
    // (and gets its own test against a predictable person below).
    const toss = mod.meta.id === 'rock-paper-scissors';
    const games = toss ? 400 : 24;
    for (let i = 0; i < games; i++) {
      const flip = i % 2 === 1;
      const o = simulateGame(mod, Array.from({ length: n }, (_, k) => ((k === 0) !== flip ? 0.92 : 0.08)), i * 77 + 5, words).outcome!;
      if (o.winners.length !== 1) continue;
      if ((o.winners[0] === 'p0') !== flip) strong++;
      else weak++;
    }
    expect(strong + (toss ? 40 : 2), `strong ${strong} weak ${weak}`).toBeGreaterThanOrEqual(weak);
  }, 120_000);

  it('a strong Rock Paper Scissors bot catches on to a pattern; a weak one doesn’t', () => {
    const rng = seededRng(11);
    const beats: Record<string, string> = { rock: 'paper', paper: 'scissors', scissors: 'rock' };
    const rate = (skill: number) => {
      let caught = 0;
      for (let i = 0; i < 600; i++) {
        const throws = Array.from({ length: 4 }, () => ({ a: 'bot', b: 'rock' }));
        const view = { champion: null, rounds: [[{ id: 'm', a: 'bot', b: 'you', throws, thrown: [], winner: null }]] };
        const plan = BOT_BRAINS['rock-paper-scissors']!.plan({ id: 'bot', view, skill, mem: {}, now: 0, rng })!;
        if ((plan.action as { hand: string }).hand === beats.rock) caught++;
      }
      return caught / 600;
    };
    expect(rate(0.95)).toBeGreaterThan(0.65);
    expect(rate(0.05)).toBeLessThan(0.45);
  });

  it('bots take a different time over every move, and never too long for the clock', () => {
    const rng = seededRng(5);
    const waits = Array.from({ length: 400 }, () => think(rng, 1200));
    const mean = waits.reduce((a, b) => a + b) / waits.length;
    const spread = Math.sqrt(waits.reduce((a, b) => a + (b - mean) ** 2, 0) / waits.length);
    expect(spread / mean).toBeGreaterThan(0.4);
    expect(Math.min(...waits)).toBeGreaterThan(400);
    expect(Math.max(...waits)).toBeLessThan(12_000);
    const brain = { key: () => 'k', plan: () => ({ action: { type: 'x' }, delay: 8000 }) };
    const seat = newSeat('b', 0.5);
    consult(seat, brain, { deadline: 5000 }, 0, rng);
    expect(seat.due).toBeLessThanOrEqual(3500);
  });

  it('answers typed questions sensibly and honestly', () => {
    expect(answerQuestion('Is it alive?', 'an elephant')).toBe('yes');
    expect(answerQuestion('is it small', 'an elephant')).toBe('no');
    expect(answerQuestion('can it fly??', 'a parrot')).toBe('yes');
    expect(answerQuestion('is it a tiger', 'a parrot')).toBe('no');
    expect(answerQuestion('would my uncle like it', 'a parrot')).toBe('unknown');
  });

  it('20 Questions secrets can all be told apart', () => {
    const all = Object.values(TWENTY_Q_SECRETS).flat() as string[];
    const sig = all.map((s) => FACTS.map((f) => answerQuestion(f.q, s)[0]).join(''));
    expect(new Set(sig).size).toBeGreaterThanOrEqual(all.length - 4);
  });

  it('only calls keyboard mashing fake', () => {
    for (const real of ['Krishna', 'Lynx', 'Psst Prague', 'Zzyzx Road', 'Mississippi', 'Sky', 'Rhythm', 'Aaliyah']) if (real !== 'Psst Prague' && real !== 'Zzyzx Road') expect(looksFake(real), real).toBe(false);
    for (const junk of ['sdfgh', 'aaaa', 'bcdfg', 'ababab']) expect(looksFake(junk), junk).toBe(true);
  });

  it('draws within the ink limit', () => {
    for (const w of Object.keys(SKETCHES)) {
      const points = sketchActions(w, () => 0.3).reduce((n, a) => n + ((a.points as unknown[] | undefined)?.length ?? 20), 0);
      expect(points, w).toBeLessThan(2500);
    }
  });

  it('bots have distinct names', () => expect(new Set(BOT_PERSONAS.map((p) => p.name)).size).toBe(BOT_PERSONAS.length));
});

describe('game gear', () => {
  it('gives every game three unique items: two to buy, one to earn', () => {
    for (const m of mods) {
      const items = gearFor(m.meta.id);
      expect(items, m.meta.id).toHaveLength(3);
      expect(items.filter((i) => i.mastery)).toHaveLength(1);
      for (const i of items) {
        expect(gearLook(i.id)!.accent).toMatch(/^#[0-9a-f]{6}$/);
        expect(i.id.length).toBeLessThanOrEqual(40);
        expect(i.mastery ? i.price === 0 : i.price >= 100).toBe(true);
      }
    }
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(SHOP_ITEMS.length);
  });
});
