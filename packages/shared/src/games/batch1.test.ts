import { describe, expect, it } from 'vitest';
import { seededRng } from '../engine.js';
import { snakeAndLadder, CLASSIC_JUMPS, randomJumps } from './snakeladder.js';
import { memoryCards, type MemoryState } from './memory.js';
import { hangman, type HangmanState } from './hangman.js';
import { wouldYouRather } from './wouldyourather.js';
import { BOT_BRAINS } from '../bots/index.js';
import { twentyQuestions } from './twentyquestions.js';
import { tambola, makeTicket, prizeMet } from './tambola.js';
import { P, start } from './test-helpers.js';

/** Rng stub that returns fixed die values via int(), otherwise seeded. */
function dice(values: number[], ctx: { rng: ReturnType<typeof seededRng> }) {
  const base = ctx.rng;
  let i = 0;
  ctx.rng = { ...base, int: (lo: number, hi: number) => (lo === 1 && hi === 6 ? values[i++ % values.length]! : base.int(lo, hi)) };
}

describe('Snake and Ladder', () => {
  it('climbs ladders, slides down snakes, and rolls again on a six', () => {
    let { state, ctx } = start(snakeAndLadder, P(2), { sixRollsAgain: true });
    const [a, b] = state.order as [string, string];
    dice([4, 6, 2], ctx);
    state = snakeAndLadder.apply(state, a, { type: 'roll' }, ctx);
    expect(state.pos[a]).toBe(14); // ladder 4 → 14
    expect(state.last?.via).toBe('ladder');
    state = snakeAndLadder.apply(state, b, { type: 'roll' }, ctx); // 6
    expect(state.order[state.turn]).toBe(b); // extra roll
    state = snakeAndLadder.apply(state, b, { type: 'roll' }, ctx); // 6 + 2 = 8
    expect(state.pos[b]).toBe(8);
    expect(() => snakeAndLadder.apply(state, b, { type: 'roll' }, ctx)).toThrow(/turn/);
  });

  it('bounces off 100 with exact finish and declares a winner on exactly 100', () => {
    let { state, ctx } = start(snakeAndLadder, P(2), { sixRollsAgain: false });
    const a = state.order[0]!;
    state = { ...state, pos: { ...state.pos, [a]: 97 } };
    dice([5], ctx);
    state = snakeAndLadder.apply(state, a, { type: 'roll' }, ctx);
    expect(state.last).toMatchObject({ bounced: true, landed: 98 });
    expect(state.pos[a]).toBe(78); // 98 is a snake on the classic board
    const s2 = { ...state, turn: 0, pos: { ...state.pos, [a]: 97 } };
    dice([3], ctx);
    const won = snakeAndLadder.apply(s2, a, { type: 'roll' }, ctx);
    expect(won.winner).toBe(a);
    expect(snakeAndLadder.outcome(won)?.winners).toEqual([a]);
  });

  it('three sixes in a row cancel the move', () => {
    let { state, ctx } = start(snakeAndLadder, P(2));
    const a = state.order[0]!;
    dice([6, 6, 6], ctx);
    state = snakeAndLadder.apply(state, a, { type: 'roll' }, ctx);
    state = snakeAndLadder.apply(state, a, { type: 'roll' }, ctx);
    const before = state.pos[a];
    state = snakeAndLadder.apply(state, a, { type: 'roll' }, ctx);
    expect(state.pos[a]).toBe(before);
    expect(state.order[state.turn]).not.toBe(a);
  });

  it('random boards are valid', () => {
    const j = randomJumps(seededRng(3));
    const ends = new Set(Object.values(j));
    for (const [f, t] of Object.entries(j)) {
      expect(Number(f)).not.toBe(Number(t));
      expect(ends.has(Number(f))).toBe(false); // no chained jumps
      expect(t).toBeGreaterThanOrEqual(2);
      expect(t).toBeLessThanOrEqual(99);
    }
    expect(Object.keys(CLASSIC_JUMPS).length).toBe(19);
  });
});

describe('Memory Cards', () => {
  it('hides unflipped cards, scores matches and keeps the turn', () => {
    let { state, ctx } = start(memoryCards, P(2), { pairs: 8 });
    const v = memoryCards.view(state, null) as { cards: (string | null)[] };
    expect(v.cards.every((c) => c === null)).toBe(true);
    const p = state.order[0]!;
    const sym = state.cards[0]!;
    const twin = state.cards.findIndex((c, i) => i !== 0 && c === sym);
    state = memoryCards.apply(state, p, { type: 'flip', index: 0 }, ctx);
    expect((memoryCards.view(state, null) as { cards: (string | null)[] }).cards[0]).toBe(sym);
    state = memoryCards.apply(state, p, { type: 'flip', index: twin }, ctx);
    expect(state.scores[p]).toBe(1);
    expect(state.order[state.turn]).toBe(p);
    expect(() => memoryCards.apply(state, p, { type: 'flip', index: 0 }, ctx)).toThrow(/taken/);
  });

  it('a miss shows both cards briefly then passes the turn', () => {
    let { state, ctx } = start(memoryCards, P(2), { pairs: 8 });
    const p = state.order[0]!;
    const other = state.cards.findIndex((c) => c !== state.cards[0]);
    state = memoryCards.apply(state, p, { type: 'flip', index: 0 }, ctx);
    state = memoryCards.apply(state, p, { type: 'flip', index: other }, ctx);
    expect(state.phase).toBe('peek');
    expect(() => memoryCards.apply(state, p, { type: 'flip', index: 3 }, ctx)).toThrow(/flip back/);
    state = memoryCards.tick!(state, ctx.advance(1500)) as MemoryState;
    expect(state.phase).toBe('pick');
    expect(state.order[state.turn]).not.toBe(p);
    expect(state.flipped).toEqual([]);
  });
});

describe('Hangman', () => {
  it('setter mode: the secret is hidden from guessers; letters and solves score', () => {
    let { state, ctx } = start(hangman, P(3), { mode: 'setter' });
    const setter = state.setter!;
    expect(state.phase).toBe('setting');
    expect(() => hangman.apply(state, state.players.find((p) => p !== setter)!, { type: 'set', word: 'cat' }, ctx)).toThrow(/not choosing/);
    expect(() => hangman.apply(state, setter, { type: 'set', word: 'c4t' }, ctx)).toThrow(/letters/);
    state = hangman.apply(state, setter, { type: 'set', word: 'Banana', hint: 'fruit' }, ctx);
    const guesser = state.players[state.turn]!;
    expect(guesser).not.toBe(setter);
    const gv = hangman.view(state, guesser) as { secret: string | null; masked: string };
    expect(gv.secret).toBeNull();
    expect(gv.masked).toBe('______');
    expect((hangman.view(state, setter) as { secret: string }).secret).toBe('banana');
    state = hangman.apply(state, guesser, { type: 'letter', letter: 'A' }, ctx);
    expect(state.scores[guesser]).toBe(3);
    expect((hangman.view(state, guesser) as { masked: string }).masked).toBe('_a_a_a');
    const g2 = state.players[state.turn]!;
    expect(() => hangman.apply(state, g2, { type: 'letter', letter: 'a' }, ctx)).toThrow(/already/);
    state = hangman.apply(state, g2, { type: 'solve', word: 'banana' }, ctx);
    expect(state.phase).toBe('reveal');
    expect(state.result).toBe('solved');
    expect(state.scores[g2]).toBe(3 + 2 * 2); // b and n hidden
  });

  it('wrong guesses hang the word and reward the setter', () => {
    let { state, ctx } = start(hangman, P(2), { mode: 'setter', difficulty: 'hard' });
    state = hangman.apply(state, state.setter!, { type: 'set', word: 'zz' + 'z' }, ctx);
    const g = state.players[state.turn]!;
    for (const l of 'abcde') state = hangman.apply(state, g, { type: 'letter', letter: l }, ctx);
    expect(state.result).toBe('hanged');
    expect(state.scores[state.setter!]).toBe(5 + 5);
  });

  it('server mode plays all rounds to completion on timers', () => {
    let { state, ctx } = start(hangman, P(2), { mode: 'server', rounds: 2, turnSeconds: 5 });
    expect(state.phase).toBe('guessing');
    let guard = 0;
    while (state.phase !== 'done' && guard++ < 100) state = hangman.tick!(state, ctx.advance(6000)) as HangmanState;
    expect(state.phase).toBe('done');
    expect(hangman.outcome(state)).not.toBeNull();
  });
});

describe('Would You Rather', () => {
  it('hides votes until reveal and scores correct predictions', () => {
    let { state, ctx } = start(wouldYouRather, P(3), { rounds: 3 });
    const [a, b, c] = state.players as [string, string, string];
    state = wouldYouRather.apply(state, a, { type: 'vote', choice: 'a', predict: 'a' }, ctx);
    const v = wouldYouRather.view(state, b) as { rounds: { votes: object; voted: string[] }[] };
    expect(v.rounds[0]!.votes).toEqual({});
    expect(v.rounds[0]!.voted).toEqual([a]);
    expect(() => wouldYouRather.apply(state, a, { type: 'vote', choice: 'b', predict: 'b' }, ctx)).toThrow(/already/);
    state = wouldYouRather.apply(state, b, { type: 'vote', choice: 'a', predict: 'b' }, ctx);
    state = wouldYouRather.apply(state, c, { type: 'vote', choice: 'b', predict: 'a' }, ctx);
    expect(state.phase).toBe('reveal');
    expect(state.rounds[0]!.majority).toBe('a');
    expect(state.scores).toEqual({ [a]: 1, [b]: 0, [c]: 1 });
  });

  it('requires enough custom prompts', () => {
    expect(() => wouldYouRather.parseConfig({ pack: 'custom', custom: [['x1', 'y1']] })).toThrow(/at least 3/);
  });
});

describe('20 Questions', () => {
  it('asks, answers, auto-accepts an exact guess and scores', () => {
    let { state, ctx } = start(twentyQuestions, P(3));
    const ans = state.answerer;
    state = twentyQuestions.apply(state, ans, { type: 'secret', secret: 'an Elephant', kind: 'animal' }, ctx);
    const asker = state.players[state.turn]!;
    expect((twentyQuestions.view(state, asker) as { secret: string | null }).secret).toBeNull();
    state = twentyQuestions.apply(state, asker, { type: 'ask', text: 'Is it bigger than a car?' }, ctx);
    expect(() => twentyQuestions.apply(state, asker, { type: 'answer', answer: 'yes' }, ctx)).toThrow(/answerer/);
    expect(() => twentyQuestions.apply(state, ans, { type: 'answer', answer: 'correct' }, ctx)).toThrow(/yes, no/);
    state = twentyQuestions.apply(state, ans, { type: 'answer', answer: 'yes' }, ctx);
    const next = state.players[state.turn]!;
    expect(next).not.toBe(asker);
    state = twentyQuestions.apply(state, next, { type: 'guess', text: 'elephant' }, ctx);
    expect(state.phase).toBe('reveal');
    expect(state.solvedBy).toBe(next);
    expect(state.scores[next]).toBe(5 + 18);
  });

  it('the answerer scores when 20 questions run out', () => {
    let { state, ctx } = start(twentyQuestions, P(2), { questions: 10 });
    const ans = state.answerer;
    state = twentyQuestions.apply(state, ans, { type: 'random' }, ctx);
    for (let i = 0; i < 10; i++) {
      state = twentyQuestions.apply(state, state.players[state.turn]!, { type: 'ask', text: `Question number ${i}?` }, ctx);
      state = twentyQuestions.apply(state, ans, { type: 'answer', answer: 'no' }, ctx);
    }
    expect(state.phase).toBe('reveal');
    expect(state.scores[ans]).toBe(10);
  });

  it('gives up only when every guesser agrees', () => {
    let { state, ctx } = start(twentyQuestions, P(4));
    const ans = state.answerer;
    const [a, b, c] = state.players.filter((p) => p !== ans) as [string, string, string];
    const say = (p: string, agree: boolean) => { state = twentyQuestions.apply(state, p, { type: 'give-up', agree }, ctx); };
    expect(() => say(a, true)).toThrow(/nothing to give up/);
    state = twentyQuestions.apply(state, ans, { type: 'random' }, ctx);
    expect(() => say(ans, true)).toThrow(/Only the people guessing/);
    expect(() => say(a, false)).toThrow(/Nobody/);
    say(a, true);
    say(a, true); // twice is still once
    say(b, true);
    expect(state.giveUp).toEqual([a, b]);
    expect(state.phase).toBe('asking');
    // One “keep going” ends the vote, and it can't come straight back.
    say(c, false);
    expect(state.giveUp).toBeNull();
    expect(() => say(a, true)).toThrow(/keep going/);
    state = twentyQuestions.apply(state, state.players[state.turn]!, { type: 'ask', text: 'Is it alive?' }, ctx);
    // The game goes on during a vote, and the secret stays secret.
    say(a, true);
    state = twentyQuestions.apply(state, ans, { type: 'answer', answer: 'no' }, ctx);
    expect(state.giveUp).toEqual([a]);
    expect((twentyQuestions.view(state, a) as { secret: string | null }).secret).toBeNull();
    say(b, true);
    say(c, true);
    expect(state).toMatchObject({ phase: 'reveal', gaveUp: true, solvedBy: null, giveUp: null });
    expect(state.scores[ans]).toBe(10);
    expect(() => say(a, true)).toThrow(/nothing to give up/);
    state = twentyQuestions.tick!(state, { ...ctx, now: state.deadline! });
    expect(state).toMatchObject({ phase: 'secret', gaveUp: false });
  });

  it('bots go along with giving up, but never suggest it', () => {
    let { state, ctx } = start(twentyQuestions, P(3));
    state = twentyQuestions.apply(state, state.answerer, { type: 'random' }, ctx);
    const [me, bot] = state.players.filter((p) => p !== state.answerer) as [string, string];
    const brain = BOT_BRAINS['twenty-questions']!;
    expect(brain.key(state, bot) ?? '').not.toMatch(/^quit/);
    state = twentyQuestions.apply(state, me, { type: 'give-up', agree: true }, ctx);
    expect(brain.key(state, state.answerer) ?? '').not.toMatch(/^quit/);
    expect(brain.key(state, bot)).toMatch(/^quit/);
    const { action } = brain.plan({ view: state, id: bot, skill: 0.5, rng: seededRng(1), mem: {} } as never);
    expect(twentyQuestions.apply(state, bot, twentyQuestions.parseAction(action), ctx).phase).toBe('reveal');
  });

  it('a lone guesser gives up at once, and someone leaving can settle the vote', () => {
    let { state, ctx } = start(twentyQuestions, P(2));
    state = twentyQuestions.apply(state, state.answerer, { type: 'random' }, ctx);
    const guesser = state.players.find((p) => p !== state.answerer)!;
    expect(twentyQuestions.apply(state, guesser, { type: 'give-up', agree: true }, ctx).phase).toBe('reveal');
    ({ state, ctx } = start(twentyQuestions, P(3)));
    state = twentyQuestions.apply(state, state.answerer, { type: 'random' }, ctx);
    const [a, b] = state.players.filter((p) => p !== state.answerer) as [string, string];
    state = twentyQuestions.apply(state, a, { type: 'give-up', agree: true }, ctx);
    expect(twentyQuestions.removePlayer!(state, b, ctx).phase).toBe('reveal');
    // The one who suggested it leaves: no vote any more.
    expect(twentyQuestions.removePlayer!(state, a, ctx)).toMatchObject({ phase: 'asking', giveUp: null });
  });
});

describe('Tambola', () => {
  it('generates valid tickets', () => {
    const rng = seededRng(1);
    for (let t = 0; t < 200; t++) {
      const ticket = makeTicket(rng);
      expect(ticket.every((row) => row.filter((n) => n !== null).length === 5)).toBe(true);
      for (let c = 0; c < 9; c++) {
        const col = ticket.map((r) => r[c]).filter((n): n is number => n !== null);
        expect(col.length).toBeGreaterThanOrEqual(1);
        expect(col.length).toBeLessThanOrEqual(3);
        expect([...col].sort((a, b) => a - b)).toEqual(col);
        for (const n of col) expect(c === 0 ? n >= 1 && n <= 9 : c === 8 ? n >= 80 && n <= 90 : Math.floor(n / 10) === c).toBe(true);
      }
      const all = ticket.flat().filter((n) => n !== null);
      expect(new Set(all).size).toBe(15);
    }
  });

  it('validates claims against called numbers; false claims strike', () => {
    let { state, ctx } = start(tambola, P(2));
    const p = state.players[0]!;
    const ticket = state.tickets[p]![0]!;
    expect(() => tambola.apply(state, p, { type: 'claim', prize: 'early-five', ticket: 1 }, ctx)).toThrow(/don’t have/);
    state = tambola.apply(state, p, { type: 'claim', prize: 'early-five', ticket: 0 }, ctx);
    expect(state.strikes[p]).toBe(1);
    // Call this player's top row.
    const top = ticket[0]!.filter((n): n is number => n !== null);
    state = { ...state, called: top, bag: state.bag.filter((n) => !top.includes(n)) };
    expect(prizeMet(ticket, 'top-line', new Set(top))).toBe(true);
    state = tambola.apply(state, p, { type: 'claim', prize: 'top-line', ticket: 0 }, ctx);
    state = tambola.apply(state, p, { type: 'claim', prize: 'early-five', ticket: 0 }, ctx);
    expect(state.scores[p]).toBe(25);
    expect(() => tambola.apply(state, state.players[1]!, { type: 'claim', prize: 'top-line', ticket: 0 }, ctx)).toThrow(/already been won/);
    const v = tambola.view(state, state.players[1]!) as { tickets: Record<string, unknown>; bag?: unknown };
    expect(Object.keys(v.tickets)).toEqual([state.players[1]]);
    expect(v.bag).toBeUndefined();
  });

  it('calls all numbers then ends', () => {
    let { state, ctx } = start(tambola, P(2), { callSeconds: 2 });
    for (let i = 0; i < 95; i++) state = tambola.tick!(state, ctx.advance(3100));
    expect(state.called).toHaveLength(90);
    expect(state.finished).toBe(true);
  });
});
