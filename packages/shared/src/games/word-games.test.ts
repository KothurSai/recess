import { describe, expect, it } from 'vitest';
import { wordChain, WORD_CHAIN_DIFFICULTY } from './wordchain.js';
import { namePlaceAnimalThing as npat, scoreRound, autoValid, type NpatState } from './npat.js';
import { P, start } from './test-helpers.js';

const DICT = new Set(['apple', 'elephant', 'tiger', 'rabbit', 'tomato', 'orange', 'eagle', 'egg', 'goat', 'eel', 'lemon', 'night', 'nest', 'table', 'extraordinary']);
const services = { isWord: (w: string) => DICT.has(w) };

describe('Word Chain', () => {
  const begin = (cfg = {}) => {
    const r = start(wordChain, P(3), { difficulty: 'easy', lives: 1, ...cfg }, 7, { services });
    r.state = { ...r.state, letter: 'A' };
    return r;
  };

  it('accepts valid chained words and moves the letter on', () => {
    let { state, ctx } = begin();
    const first = state.order[0]!;
    state = wordChain.apply(state, first, { type: 'word', word: ' Apple ' }, ctx);
    expect(state.letter).toBe('E');
    expect(state.points[first]).toBe(5);
    state = wordChain.apply(state, state.order[state.turn]!, { type: 'word', word: 'elephant' }, ctx);
    expect(state.letter).toBe('T');
  });

  it('rejects wrong letter, repeats, non-words, short words and wrong turn', () => {
    let { state, ctx } = begin();
    const p = state.order[0]!;
    expect(() => wordChain.apply(state, p, { type: 'word', word: 'tiger' }, ctx)).toThrow(/start with/);
    expect(() => wordChain.apply(state, p, { type: 'word', word: 'aqzx' }, ctx)).toThrow(/dictionary/);
    expect(() => wordChain.apply(state, p, { type: 'word', word: 'a b' }, ctx)).toThrow(/Letters only/);
    expect(() => wordChain.apply(state, state.order[1]!, { type: 'word', word: 'apple' }, ctx)).toThrow(/turn/);
    state = wordChain.apply(state, p, { type: 'word', word: 'apple' }, ctx);
    state = { ...state, letter: 'A' };
    expect(() => wordChain.apply(state, state.order[state.turn]!, { type: 'word', word: 'apple' }, ctx)).toThrow(/already/);
    const hard = begin({ difficulty: 'hard' });
    hard.state = { ...hard.state, letter: 'E' };
    expect(() => wordChain.apply(hard.state, hard.state.order[0]!, { type: 'word', word: 'egg' }, hard.ctx)).toThrow(/at least 5/);
  });

  it('timeouts cost lives, eliminate, and the last player wins', () => {
    let { state, ctx } = begin();
    const secs = WORD_CHAIN_DIFFICULTY.easy.seconds;
    state = wordChain.tick!(state, ctx.advance(secs * 1000 + 1));
    expect(state.lives[state.order[0]!]).toBe(0);
    state = wordChain.tick!(state, ctx.advance(secs * 1000 + 1));
    expect(state.finished).toBe(true);
    expect(wordChain.outcome(state)?.winners).toEqual([state.order[2]]);
  });

  it('the clock shrinks each rotation', () => {
    let { state, ctx } = begin({ lives: 3 });
    const p0 = state.turnSeconds;
    for (let i = 0; i < 3; i++) state = wordChain.tick!(state, ctx.advance(state.turnSeconds * 1000 + 1));
    expect(state.turnSeconds).toBe(p0 - 1);
  });

  it('fails safe when no dictionary is injected', () => {
    const r = start(wordChain, P(2), {}, 1);
    const s = { ...r.state, letter: 'A' };
    expect(() => wordChain.apply(s, s.order[0]!, { type: 'word', word: 'apple' }, r.ctx)).toThrow(/Dictionary/);
  });
});

describe('Name Place Animal Thing', () => {
  const begin = (n = 3, cfg = {}) => {
    const r = start(npat, P(n), { rounds: 1, ...cfg }, 11, { hostId: 'p1' });
    r.state.rounds[0]!.letter = 'M';
    return r;
  };

  it('validates answers by first letter', () => {
    expect(autoValid('Mumbai', 'M')).toBe(true);
    expect(autoValid(' mumbai', 'm')).toBe(true);
    expect(autoValid('Delhi', 'M')).toBe(false);
    expect(autoValid('M', 'M')).toBe(false);
    expect(autoValid('', 'M')).toBe(false);
  });

  it('hides other sheets while answering and moves to review when all lock in', () => {
    let { state, ctx } = begin();
    state = npat.apply(state, 'p1', { type: 'submit', answers: ['Meera', 'Mumbai', 'Monkey', 'Mug'] }, ctx);
    const v = npat.view(state, 'p2') as NpatState & { rounds: { answers: Record<string, string[]>; locked: string[] }[] };
    expect(v.rounds[0]!.answers).toEqual({});
    expect(v.rounds[0]!.locked).toEqual(['p1']);
    expect(() => npat.apply(state, 'p1', { type: 'submit', answers: [] }, ctx)).toThrow(/already/);
    state = npat.apply(state, 'p2', { type: 'submit', answers: ['Mohan', 'Mumbai', 'Mouse', ''] }, ctx);
    state = npat.apply(state, 'p3', { type: 'submit', answers: ['Manish', 'Delhi', 'Mongoose', 'Mirror'] }, ctx);
    expect(state.phase).toBe('review');
  });

  it('calling STOP shortens everyone else’s clock to 10 seconds', () => {
    let { state, ctx } = begin();
    const before = state.deadline!;
    state = npat.apply(state, 'p1', { type: 'submit', answers: ['Meera', 'Mumbai', 'Monkey', 'Mug'] }, ctx);
    expect(state.stopCalledBy).toBe('p1');
    expect(state.deadline).toBe(ctx.now + 10_000);
    expect(state.deadline).toBeLessThan(before);
  });

  it('scores unique 10, shared 5, invalid 0; majority challenges strike; host overrides', () => {
    let { state, ctx } = begin();
    state = npat.apply(state, 'p1', { type: 'submit', answers: ['Meera', 'Mumbai', 'Monkey', 'Mug'] }, ctx);
    state = npat.apply(state, 'p2', { type: 'submit', answers: ['Mohan', 'the mumbai', 'Mouse', ''] }, ctx);
    state = npat.apply(state, 'p3', { type: 'submit', answers: ['Manish', 'Delhi', 'Mxyzzy', 'Mirror'] }, ctx);
    // p1 and p2 both challenge p3's fake animal → struck (2 of 2 others)
    state = npat.apply(state, 'p1', { type: 'challenge', player: 'p3', cat: 2, on: true }, ctx);
    state = npat.apply(state, 'p2', { type: 'challenge', player: 'p3', cat: 2, on: true }, ctx);
    // one challenge alone on p1's Mug isn't a majority
    state = npat.apply(state, 'p3', { type: 'challenge', player: 'p1', cat: 3, on: true }, ctx);
    expect(() => npat.apply(state, 'p1', { type: 'challenge', player: 'p1', cat: 0, on: true }, ctx)).toThrow(/own/);
    expect(() => npat.apply(state, 'p2', { type: 'referee', player: 'p1', cat: 0, verdict: 'invalid' }, ctx)).toThrow(/host/);
    // host forces p2's blank? not allowed; host strikes p2's Mouse instead
    state = npat.apply(state, 'p1', { type: 'referee', player: 'p2', cat: 2, verdict: 'invalid' }, ctx);
    for (const p of ['p1', 'p2', 'p3']) state = npat.apply(state, p, { type: 'done-review' }, ctx);
    expect(state.phase).toBe('results');
    const sc = state.rounds[0]!.scores!;
    expect(sc.p1).toEqual([10, 5, 10, 10]);
    expect(sc.p2).toEqual([10, 5, 0, 0]);
    expect(sc.p3).toEqual([10, 0, 0, 10]);
    expect(state.totals).toEqual({ p1: 35, p2: 15, p3: 20 });
    state = npat.tick!(state, ctx.advance(7000));
    expect(state.phase).toBe('done');
    expect(npat.outcome(state)?.winners).toEqual(['p1']);
  });

  it('pens-down on timeout submits blanks, plays multiple rounds without repeating letters', () => {
    let { state, ctx } = start(npat, P(2), { rounds: 3, roundSeconds: 20, reviewSeconds: 10 }, 5);
    let guard = 0;
    while (state.phase !== 'done' && guard++ < 20) state = npat.tick!(state, ctx.advance(30_000));
    expect(state.phase).toBe('done');
    expect(new Set(state.usedLetters).size).toBe(3);
    expect(npat.outcome(state)).toMatchObject({ draw: true });
  });

  it('scoreRound ignores duplicate groups among struck answers', () => {
    const round = {
      letter: 'C',
      answers: { a: ['Cat'], b: ['cat'], c: ['Cow'] },
      challenges: { a: [[]], b: [['a', 'c']], c: [[]] },
      referee: { a: [null], b: [null], c: [null] },
      reviewDone: [],
      scores: null,
    };
    expect(scoreRound(round, ['a', 'b', 'c'], 1)).toEqual({ a: [10], b: [0], c: [10] });
  });

  it('rejects bad custom categories', () => {
    expect(() => npat.parseConfig({ categories: ['<script>', 'x'] })).toThrow();
    expect(npat.parseConfig({ categories: ['Food', 'Movie'] }).categories).toEqual(['Food', 'Movie']);
  });
});
