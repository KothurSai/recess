import { describe, expect, it } from 'vitest';
import { GameError } from '../engine.js';
import { ticTacToe, findLine } from './tictactoe.js';
import { dotsAndBoxes } from './dotsandboxes.js';
import { sos, sosLinesThrough } from './sos.js';
import { P, start } from './test-helpers.js';

describe('Tic Tac Toe', () => {
  it('detects a row win and reports the winning line', () => {
    let { state, ctx } = start(ticTacToe, P(2));
    const [x, o] = state.players;
    for (const [p, c] of [[x, 0], [o, 3], [x, 1], [o, 4], [x, 2]] as const) state = ticTacToe.apply(state, p, { type: 'place', cell: c }, ctx);
    expect(state.finished).toBe(true);
    expect(state.winner).toBe(x);
    expect(state.winLine).toEqual([0, 1, 2]);
    expect(ticTacToe.outcome(state)?.winners).toEqual([x]);
  });

  it('detects a draw on a full board', () => {
    let { state, ctx } = start(ticTacToe, P(2));
    const [x, o] = state.players;
    // X O X / X O O / O X X
    const seq = [0, 1, 2, 4, 3, 5, 7, 6, 8];
    seq.forEach((c, i) => (state = ticTacToe.apply(state, i % 2 === 0 ? x : o, { type: 'place', cell: c }, ctx)));
    expect(state.finished).toBe(true);
    expect(ticTacToe.outcome(state)).toMatchObject({ draw: true, winners: [] });
  });

  it('rejects out-of-turn, occupied and off-board moves without mutating state', () => {
    const { state, ctx } = start(ticTacToe, P(2));
    const [x, o] = state.players;
    expect(() => ticTacToe.apply(state, o, { type: 'place', cell: 0 }, ctx)).toThrow(GameError);
    const s2 = ticTacToe.apply(state, x, { type: 'place', cell: 0 }, ctx);
    expect(() => ticTacToe.apply(s2, o, { type: 'place', cell: 0 }, ctx)).toThrow(/taken/);
    expect(() => ticTacToe.apply(s2, o, { type: 'place', cell: 9 }, ctx)).toThrow(/off the board/);
    expect(state.board.every((c) => c === null)).toBe(true);
  });

  it('supports 5x5 with 4 in a row and diagonal detection', () => {
    const board = Array(25).fill(null) as (0 | 1 | null)[];
    [0, 6, 12, 18].forEach((i) => (board[i] = 0));
    expect(findLine(board, 5, 4, 12)).toEqual([0, 6, 12, 18]);
    expect(findLine(board, 5, 5, 12)).toBeNull();
  });

  it('plays a random legal move on timeout and records it in history', () => {
    let { state, ctx } = start(ticTacToe, P(2), { turnSeconds: 10 });
    ctx.advance(10_001);
    state = ticTacToe.tick!(state, ctx);
    expect(state.history).toHaveLength(1);
    expect(state.history[0]!.auto).toBe(true);
    expect(state.turn).toBe(1);
  });

  it('awards the game to the remaining player on forfeit', () => {
    const { state, ctx } = start(ticTacToe, P(2));
    const s = ticTacToe.removePlayer!(state, state.players[0], ctx);
    expect(ticTacToe.outcome(s)?.winners).toEqual([state.players[1]]);
  });

  it('validates action payloads', () => {
    expect(() => ticTacToe.parseAction({ type: 'place', cell: 'x' })).toThrow(GameError);
    expect(() => ticTacToe.parseAction({ type: 'hack' })).toThrow(GameError);
    expect(ticTacToe.parseConfig({ size: 3, winLength: 5 }).winLength).toBe(3);
  });
});

describe('Dots and Boxes', () => {
  it('completing a box scores and grants another turn', () => {
    let { state, ctx } = start(dotsAndBoxes, P(2), { rows: 2, cols: 2 });
    const [a, b] = state.players;
    state = dotsAndBoxes.apply(state, a!, { type: 'line', o: 'h', r: 0, c: 0 }, ctx);
    state = dotsAndBoxes.apply(state, b!, { type: 'line', o: 'v', r: 0, c: 0 }, ctx);
    state = dotsAndBoxes.apply(state, a!, { type: 'line', o: 'v', r: 0, c: 1 }, ctx);
    expect(state.players[state.turn]).toBe(b);
    state = dotsAndBoxes.apply(state, b!, { type: 'line', o: 'h', r: 1, c: 0 }, ctx);
    expect(state.boxes[0]![0]).toBe(1);
    expect(state.scores[1]).toBe(1);
    expect(state.players[state.turn]).toBe(b); // extra turn
  });

  it('a single line can close two boxes at once', () => {
    let { state, ctx } = start(dotsAndBoxes, P(2), { rows: 1, cols: 2, turnSeconds: 0 });
    const moves: [('h' | 'v'), number, number][] = [['h', 0, 0], ['h', 1, 0], ['v', 0, 0], ['h', 0, 1], ['h', 1, 1], ['v', 0, 2]];
    for (const [o, r, c] of moves) state = dotsAndBoxes.apply(state, state.players[state.turn]!, { type: 'line', o, r, c }, ctx);
    const mover = state.turn;
    state = dotsAndBoxes.apply(state, state.players[mover]!, { type: 'line', o: 'v', r: 0, c: 1 }, ctx);
    expect(state.scores[mover]).toBe(2);
    expect(state.finished).toBe(true);
    expect(dotsAndBoxes.outcome(state)?.winners).toEqual([state.players[mover]]);
  });

  it('rejects duplicate lines and out-of-turn moves', () => {
    let { state, ctx } = start(dotsAndBoxes, P(3));
    const first = state.players[0]!;
    state = dotsAndBoxes.apply(state, first, { type: 'line', o: 'h', r: 0, c: 0 }, ctx);
    expect(() => dotsAndBoxes.apply(state, state.players[state.turn]!, { type: 'line', o: 'h', r: 0, c: 0 }, ctx)).toThrow(/already/);
    expect(() => dotsAndBoxes.apply(state, first, { type: 'line', o: 'h', r: 1, c: 0 }, ctx)).toThrow(/turn/);
    expect(() => dotsAndBoxes.apply(state, state.players[state.turn]!, { type: 'line', o: 'h', r: 8, c: 0 }, ctx)).toThrow(/off the grid/);
  });

  it('finishes a whole game via timeouts and declares a winner or tie', () => {
    let { state, ctx } = start(dotsAndBoxes, P(2), { rows: 3, cols: 3, turnSeconds: 5 });
    let guard = 0;
    while (!state.finished && guard++ < 100) state = dotsAndBoxes.tick!(state, ctx.advance(5_001));
    expect(state.finished).toBe(true);
    expect(state.scores.reduce((a, b) => a + b)).toBe(9);
    expect(dotsAndBoxes.outcome(state)).not.toBeNull();
  });

  it('skips forfeited players and ends when one remains', () => {
    let { state, ctx } = start(dotsAndBoxes, P(3));
    const [a, b, c] = state.players;
    state = dotsAndBoxes.removePlayer!(state, a!, ctx);
    expect(state.players[state.turn]).toBe(b);
    state = dotsAndBoxes.removePlayer!(state, b!, ctx);
    expect(state.finished).toBe(true);
    expect(dotsAndBoxes.outcome(state)?.winners).toEqual([c]);
  });
});

describe('SOS', () => {
  it('finds SOS lines in every direction through the placed cell', () => {
    const b: ('S' | 'O' | null)[] = Array(9).fill(null);
    b[0] = 'S'; b[4] = 'O'; b[8] = 'S'; // diagonal
    b[3] = 'S'; b[5] = 'S'; // row through centre
    b[1] = 'S'; b[7] = 'S'; // column through centre
    expect(sosLinesThrough(b, 3, 4)).toHaveLength(3);
    b[2] = 'S'; b[6] = 'S';
    expect(sosLinesThrough(b, 3, 4)).toHaveLength(4);
  });

  it('scores multiple SOS in a single move and keeps the turn', () => {
    let { state, ctx } = start(sos, P(2), { size: 3 });
    const [a, b] = state.players as [string, string];
    const play = (p: string, cell: number, letter: 'S' | 'O') => (state = sos.apply(state, p, { type: 'place', cell, letter }, ctx));
    play(a, 3, 'S'); play(b, 5, 'S'); play(a, 1, 'S'); play(b, 7, 'S');
    expect(state.scores).toEqual([0, 0]);
    play(a, 4, 'O');
    expect(state.scores[0]).toBe(2);
    expect(state.players[state.turn]).toBe(a);
    expect(state.lines).toHaveLength(2);
  });

  it('rejects filled cells, other turns and bad letters', () => {
    let { state, ctx } = start(sos, P(2), { size: 3 });
    const [a, b] = state.players as [string, string];
    state = sos.apply(state, a, { type: 'place', cell: 0, letter: 'S' }, ctx);
    expect(() => sos.apply(state, b, { type: 'place', cell: 0, letter: 'O' }, ctx)).toThrow(/filled/);
    expect(() => sos.apply(state, a, { type: 'place', cell: 1, letter: 'O' }, ctx)).toThrow(/turn/);
    expect(() => sos.parseAction({ type: 'place', cell: 1, letter: 'X' })).toThrow(GameError);
  });

  it('ends when the grid is full', () => {
    let { state, ctx } = start(sos, P(2), { size: 3, turnSeconds: 5 });
    for (let i = 0; i < 9; i++) state = sos.tick!(state, ctx.advance(5_001));
    expect(state.finished).toBe(true);
    const o = sos.outcome(state)!;
    expect(o.draw || o.winners.length === 1).toBe(true);
  });
});
