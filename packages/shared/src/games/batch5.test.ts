import { describe, expect, it } from 'vitest';
import { connectFour, dropRow, type ConnectFourState } from './connectfour.js';
import { typeRacer, type TypeRacerState } from './typeracer.js';
import { typingTest, type TypingTestState } from './typingtest.js';
import { markGuess, wordleRace, type WordleState } from './wordlerace.js';
import { sequenceMemory, type SequenceState } from './sequencememory.js';
import { WORDLE_ANSWERS } from '../data/typing.js';
import { P, start } from './test-helpers.js';

describe('Connect 4', () => {
  it('discs fall, four in a row wins, full columns are rejected', () => {
    let { state, ctx } = start(connectFour, P(2), { turnSeconds: 0 });
    const [a, b] = state.players;
    const play = (p: string, col: number) => (state = connectFour.apply(state, p, { type: 'drop', col }, ctx) as ConnectFourState);
    play(a, 3);
    expect(state.board[5 * 7 + 3]).toBe(0); // bottom row
    expect(() => connectFour.apply(state, a, { type: 'drop', col: 3 }, ctx)).toThrow(/not your turn/);
    play(b, 3);
    expect(state.board[4 * 7 + 3]).toBe(1); // stacked on top
    play(a, 0); play(b, 6); play(a, 1); play(b, 6); play(a, 2);
    expect(state.finished).toBe(true);
    expect(state.winner).toBe(a);
    expect(state.winLine).toHaveLength(4);
    expect(connectFour.outcome(state)?.winners).toEqual([a]);
  });

  it('detects diagonals and refuses a full column', () => {
    let { state, ctx } = start(connectFour, P(2), { turnSeconds: 0 });
    const [a, b] = state.players;
    const seq: [string, number][] = [[a, 0], [b, 1], [a, 1], [b, 2], [a, 2], [b, 3], [a, 2], [b, 3], [a, 3], [b, 6], [a, 3]];
    for (const [p, c] of seq) state = connectFour.apply(state, p, { type: 'drop', col: c }, ctx) as ConnectFourState;
    expect(state.winner).toBe(a);
    let s2 = start(connectFour, P(2), { turnSeconds: 0 }).state;
    for (let i = 0; i < 6; i++) s2 = connectFour.apply(s2, s2.players[s2.turn], { type: 'drop', col: 5 }, ctx) as ConnectFourState;
    expect(dropRow(s2, 5)).toBe(-1);
    expect(() => connectFour.apply(s2, s2.players[s2.turn], { type: 'drop', col: 5 }, ctx)).toThrow(/full/);
  });
});

describe('Type Racer', () => {
  it('words must match in order; finish order and WPM come from server time', () => {
    let { state, ctx } = start(typeRacer, P(2), { custom: 'one two three four five six seven eight' });
    expect(() => typeRacer.apply(state, 'p1', { type: 'word', index: 0, word: 'one' }, ctx)).toThrow(/green light/);
    ctx.advance(3600);
    state = typeRacer.tick!(state, ctx) as TypeRacerState;
    expect(state.phase).toBe('race');
    expect(() => typeRacer.apply(state, 'p1', { type: 'word', index: 0, word: 'One' }, ctx)).toThrow(/doesn’t match/);
    expect(() => typeRacer.apply(state, 'p1', { type: 'word', index: 1, word: 'two' }, ctx)).toThrow(/Out of sync/);
    for (const [i, w] of state.words.entries()) {
      ctx.advance(400);
      state = typeRacer.apply(state, 'p1', { type: 'word', index: i, word: w }, ctx) as TypeRacerState;
    }
    expect(state.racers.p1!.place).toBe(1);
    expect(state.racers.p1!.wpm).toBeGreaterThan(20);
    expect(state.phase).toBe('race'); // p2 still racing
    ctx.advance(200_000);
    state = typeRacer.tick!(state, ctx) as TypeRacerState;
    expect(typeRacer.outcome(state)?.winners).toEqual(['p1']);
  });

  it('rejects inhuman speed', () => {
    let { state, ctx } = start(typeRacer, P(2), { custom: 'aaaa bbbb cccc dddd eeee ffff gggg hhhh iiii jjjj' });
    ctx.advance(3600);
    expect(() => {
      for (const [i, w] of state.words.entries()) {
        ctx.advance(10);
        state = typeRacer.apply(state, 'p1', { type: 'word', index: i, word: w }, ctx) as TypeRacerState;
      }
    }).toThrow(/humanly possible/);
  });
});

describe('Typing Test', () => {
  it('marks words, counts only correct characters, and is solo practice alone', () => {
    let { state, ctx } = start(typingTest, P(1), { seconds: 15 });
    ctx.advance(3000);
    state = typingTest.tick!(state, ctx) as TypingTestState;
    for (let i = 0; i < 10; i++) {
      ctx.advance(500);
      const w = state.words[i]!;
      state = typingTest.apply(state, 'p1', { type: 'word', text: i === 3 ? 'oops' : w }, ctx) as TypingTestState;
    }
    const t = state.typists.p1!;
    expect(t.correct).toBe(9);
    expect(t.wrong).toBe(1);
    expect(t.accuracy).toBe(90);
    ctx.advance(20_000);
    state = typingTest.tick!(state, ctx) as TypingTestState;
    expect(() => typingTest.apply(state, 'p1', { type: 'word', text: 'late' }, ctx)).toThrow(/Time’s up/);
    const out = typingTest.outcome(state)!;
    expect(out.solo).toBe(true);
    expect(out.scores.p1).toBeGreaterThan(0);
  });
});

describe('Wordle Race', () => {
  it('colours repeated letters like Wordle does', () => {
    expect(markGuess('speed', 'abide')).toEqual(['x', 'x', 'y', 'x', 'y']);
    expect(markGuess('eerie', 'there')).toEqual(['y', 'x', 'y', 'x', 'g']);
    expect(markGuess('hello', 'hello')).toEqual(['g', 'g', 'g', 'g', 'g']);
    expect(WORDLE_ANSWERS.every((w) => /^[a-z]{5}$/.test(w))).toBe(true);
  });

  it('hides opponents’ letters but not colours; scores the first solver higher', () => {
    let { state, ctx } = start(wordleRace, P(2), { rounds: 1 });
    const secret = state.secrets[0]!;
    const other = WORDLE_ANSWERS.find((w) => w !== secret)!;
    state = wordleRace.apply(state, 'p2', { type: 'guess', word: other }, ctx) as WordleState;
    expect(() => wordleRace.apply(state, 'p1', { type: 'guess', word: 'zzzzz' }, ctx)).toThrow(/word list/);
    const v = wordleRace.view(state, 'p1') as WordleState & { secret: string | null };
    expect(v.secret).toBeNull();
    expect(v.boards.p2!.guesses[0]!.word).toBe('');
    expect(v.boards.p2!.guesses[0]!.marks).toHaveLength(5);
    ctx.advance(5000);
    state = wordleRace.apply(state, 'p1', { type: 'guess', word: secret }, ctx) as WordleState;
    ctx.advance(5000);
    state = wordleRace.apply(state, 'p2', { type: 'guess', word: secret.toUpperCase() }, ctx) as WordleState;
    expect(state.phase).toBe('reveal');
    expect(state.scores.p1).toBeGreaterThan(state.scores.p2!);
    ctx.advance(7000);
    state = wordleRace.tick!(state, ctx) as WordleState;
    expect(wordleRace.outcome(state)?.winners).toEqual(['p1']);
  });
});

describe('Sequence Memory', () => {
  it('shows then hides the sequence, grows each level, and lives run out', () => {
    let { state, ctx } = start(sequenceMemory, P(2), { lives: 1 });
    const seq = state.sequence.slice();
    expect((sequenceMemory.view(state, 'p1') as SequenceState).sequence).toEqual(seq);
    ctx.advance(10_000);
    state = sequenceMemory.tick!(state, ctx) as SequenceState;
    expect(state.phase).toBe('input');
    expect((sequenceMemory.view(state, 'p1') as SequenceState).sequence).toEqual([]);
    for (const t of seq) state = sequenceMemory.apply(state, 'p1', { type: 'tap', tile: t }, ctx) as SequenceState;
    state = sequenceMemory.apply(state, 'p2', { type: 'tap', tile: (seq[0]! + 1) % 9 }, ctx) as SequenceState;
    expect(state.phase).toBe('result');
    expect(state.seq.p2!.out).toBe(true);
    ctx.advance(2000);
    state = sequenceMemory.tick!(state, ctx) as SequenceState;
    expect(state.phase).toBe('done'); // last memory standing
    expect(sequenceMemory.outcome(state)?.winners).toEqual(['p1']);
  });

  it('solo keeps going while you get it right', () => {
    let { state, ctx } = start(sequenceMemory, P(1));
    for (let level = 1; level <= 3; level++) {
      ctx.advance(20_000);
      state = sequenceMemory.tick!(state, ctx) as SequenceState;
      const seq = state.sequence;
      for (const t of seq) state = sequenceMemory.apply(state, 'p1', { type: 'tap', tile: t }, ctx) as SequenceState;
      ctx.advance(2000);
      state = sequenceMemory.tick!(state, ctx) as SequenceState;
      expect(state.level).toBe(level + 1);
      expect(state.sequence).toHaveLength(level + 3);
    }
  });
});

import { guessTheDrawing, type DrawingState } from './drawing.js';

describe('Skribbl upgrades', () => {
  it('custom words, word choices, rounds, fills and likes', () => {
    const words = ['chai stall', 'auto', 'jalebi', 'monsoon', 'kabaddi'];
    expect(() => guessTheDrawing.parseConfig({ customWords: ['one', 'two'], customOnly: true })).toThrow(/at least 5/);
    let { state, ctx } = start(guessTheDrawing, P(3), { customWords: words, customOnly: true, wordChoices: 4, rounds: 3, hints: 3 });
    expect(state.queue).toHaveLength(9);
    expect(state.options).toHaveLength(4);
    expect(state.options.every((o) => words.includes(o))).toBe(true);
    const d = state.drawer;
    const [g1, g2] = state.players.filter((p) => p !== d) as [string, string];
    state = guessTheDrawing.apply(state, d, { type: 'pick', word: 3 }, ctx) as DrawingState;
    state = guessTheDrawing.apply(state, d, { type: 'fill', id: 'f1', colour: 2, point: [500, 500] }, ctx) as DrawingState;
    expect(state.strokes[0]!.fill).toBe(true);
    expect(() => guessTheDrawing.apply(state, g1, { type: 'fill', id: 'f2', colour: 2, point: [5, 5] }, ctx)).toThrow(/Only the drawer/);
    const before = state.scores[d]!;
    state = guessTheDrawing.apply(state, g1, { type: 'rate', like: true }, ctx) as DrawingState;
    state = guessTheDrawing.apply(state, g2, { type: 'rate', like: true }, ctx) as DrawingState;
    state = guessTheDrawing.apply(state, g2, { type: 'rate', like: false }, ctx) as DrawingState;
    expect(state.scores[d]).toBe(before + 5);
    expect(() => guessTheDrawing.apply(state, d, { type: 'rate', like: true }, ctx)).toThrow(/own drawing/);
    // Three hints spread across the clock.
    let hints = 0;
    for (let t = 0; t < 79; t++) {
      ctx.advance(1000);
      state = guessTheDrawing.tick!(state, ctx) as DrawingState;
      hints = state.hints.length;
    }
    expect(hints).toBe(3);
  });

  it('filters profanity out of custom words', () => {
    const c = guessTheDrawing.parseConfig({ customWords: ['kite', 'Kite', 'shit'] });
    expect(c.customWords).toEqual(['kite']);
  });
});
