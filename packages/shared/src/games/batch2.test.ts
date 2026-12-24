import { describe, expect, it } from 'vitest';
import { ludo, absSquare, legalTokens, HOME, type LudoState } from './ludo.js';
import { paperFootball, legalMoves, type PaperFootballState } from './paperfootball.js';
import { chineseWhispers, chainFor, type WhispersState } from './whispers.js';
import { truthOrDare, type TruthOrDareState } from './truthordare.js';
import { antakshari, nextLetter } from './antakshari.js';
import { guessTheDrawing, type DrawingState } from './drawing.js';
import { P, start } from './test-helpers.js';

function fixDice(ctx: { rng: { int(lo: number, hi: number): number } }, values: number[]) {
  const base = ctx.rng;
  let i = 0;
  ctx.rng = { ...base, int: (lo: number, hi: number) => (lo === 1 && hi === 6 ? values[i++ % values.length]! : base.int(lo, hi)) } as never;
}

describe('Ludo', () => {
  it('needs a 6 to leave the yard and gives another roll', () => {
    let { state, ctx } = start(ludo, P(2));
    const a = state.seats[0]!;
    fixDice(ctx, [3]);
    state = ludo.apply(state, a.player, { type: 'roll' }, ctx);
    expect(state.lastRoll?.passed).toBe(true);
    expect(state.seats[state.turn]!.player).not.toBe(a.player);
    state = { ...state, turn: 0 };
    fixDice(ctx, [6, 4]);
    state = ludo.apply(state, a.player, { type: 'roll' }, ctx); // 6 with 4 yard tokens: choose
    expect(state.phase).toBe('move');
    state = ludo.apply(state, a.player, { type: 'move', token: 2 }, ctx);
    expect(state.tokens[a.colour][2]).toBe(0);
    expect(state.phase).toBe('roll');
    expect(state.seats[state.turn]!.player).toBe(a.player); // bonus roll
    state = ludo.apply(state, a.player, { type: 'roll' }, ctx); // 4, only one legal token → auto-move
    expect(state.tokens[a.colour][2]).toBe(4);
  });

  it('captures a lone token but not on safe squares or blocks', () => {
    let { state, ctx } = start(ludo, P(2));
    const red = state.seats.find((x) => x.colour === 'red')!;
    const yellow = state.seats.find((x) => x.colour === 'yellow')!;
    // Put a yellow token on absolute square 5 (yellow starts at 26 → progress 31).
    state = { ...state, turn: state.seats.indexOf(red), tokens: { ...state.tokens, red: [2, -1, -1, -1], yellow: [31, -1, -1, -1] } };
    expect(absSquare('yellow', 31)).toBe(5);
    fixDice(ctx, [3]);
    state = ludo.apply(state, red.player, { type: 'roll' }, ctx);
    expect(state.tokens.yellow[0]).toBe(-1);
    expect(state.last?.captured).toEqual([{ colour: 'yellow', token: 0 }]);
    expect(state.seats[state.turn]!.player).toBe(red.player); // capture bonus
    // Block: two yellow tokens on square 5 can't be cut.
    let s2 = { ...state, phase: 'roll' as const, tokens: { ...state.tokens, red: [2, -1, -1, -1], yellow: [31, 31, -1, -1] } };
    s2 = ludo.apply(s2, red.player, { type: 'roll' }, ctx) as LudoState;
    expect(s2.tokens.yellow).toEqual([31, 31, -1, -1]);
    void yellow;
  });

  it('needs an exact roll to get home and the first to finish wins', () => {
    const { state } = start(ludo, P(2));
    expect(legalTokens({ tokens: { ...state.tokens, red: [54, HOME, HOME, HOME] } }, 'red', 3)).toEqual([]);
    let s = { ...state, turn: state.seats.findIndex((x) => x.colour === 'red'), tokens: { ...state.tokens, red: [54, HOME, HOME, HOME] } };
    const ctx = start(ludo, P(2)).ctx;
    fixDice(ctx, [2]);
    s = ludo.apply(s, s.seats[s.turn]!.player, { type: 'roll' }, ctx);
    expect(s.phase).toBe('done');
    expect(ludo.outcome(s)?.winners).toEqual([s.seats.find((x) => x.colour === 'red')!.player]);
  });

  it('three sixes end the turn', () => {
    let { state, ctx } = start(ludo, P(2));
    const p = state.seats[0]!;
    state = { ...state, tokens: { ...state.tokens, [p.colour]: [10, -1, -1, -1] } };
    fixDice(ctx, [6, 6, 6]);
    for (let i = 0; i < 2; i++) {
      state = ludo.apply(state, p.player, { type: 'roll' }, ctx);
      if (state.phase === 'move') state = ludo.apply(state, p.player, { type: 'move', token: 0 }, ctx);
    }
    state = ludo.apply(state, p.player, { type: 'roll' }, ctx);
    expect(state.seats[state.turn]!.player).not.toBe(p.player);
  });
});

describe('Paper Football', () => {
  const at = (s: PaperFootballState, x: number, y: number): PaperFootballState => ({ ...s, ball: [x, y] });

  it('moves, forbids reused lines and border lines, and bounces on visited points', () => {
    let { state, ctx } = start(paperFootball, P(2));
    const [a, b] = state.players;
    expect(state.ball).toEqual([4, 5]);
    expect(legalMoves(state)).toHaveLength(8);
    state = paperFootball.apply(state, a, { type: 'move', dx: 1, dy: 0 }, ctx);
    expect(state.turn).toBe(1);
    expect(() => paperFootball.apply(state, b, { type: 'move', dx: -1, dy: 0 }, ctx)).toThrow(/can’t draw/); // same line back
    state = paperFootball.apply(state, b, { type: 'move', dx: -1, dy: -1 }, ctx); // to (4,4)
    state = paperFootball.apply(state, a, { type: 'move', dx: 0, dy: 1 }, ctx); // back to centre (visited) → bounce
    expect(state.turn).toBe(0);
    // Border: from (0,3) you can't run along x = 0.
    const edge = at(state, 0, 3);
    expect(legalMoves(edge).some(([dx]) => dx === 0)).toBe(false);
  });

  it('scores into the attacked goal and declares a winner', () => {
    let { state, ctx } = start(paperFootball, P(2), { goalsToWin: 1 });
    state = { ...at(state, 4, 0), turn: 0 };
    state = paperFootball.apply(state, state.players[0], { type: 'move', dx: 0, dy: -1 }, ctx);
    expect(state.goals).toEqual([1, 0]);
    expect(paperFootball.outcome(state)?.winners).toEqual([state.players[0]]);
  });

  it('cannot enter the goal from outside the mouth', () => {
    const { state } = start(paperFootball, P(2));
    const s = at(state, 2, 0);
    expect(legalMoves(s).some(([, dy]) => dy === -1)).toBe(false);
  });

  it('plays to the end via timers (random legal moves)', () => {
    let { state, ctx } = start(paperFootball, P(2), { goalsToWin: 2, turnSeconds: 5 });
    let guard = 0;
    while (state.winner === null && guard++ < 2000) state = paperFootball.tick!(state, ctx.advance(5100)) as PaperFootballState;
    expect(state.winner).not.toBeNull();
  });
});

describe('Chinese Whispers', () => {
  it('rotates chains so each player only ever sees one incoming line during the peek', () => {
    let { state, ctx } = start(chineseWhispers, P(3), { peekSeconds: 4 });
    const [a, b, c] = state.players as [string, string, string];
    expect(chainFor(3, 1, 1)).toBe(0);
    state = chineseWhispers.apply(state, a, { type: 'write', text: 'Alpha message' }, ctx);
    state = chineseWhispers.apply(state, b, { type: 'write', text: 'Bravo message' }, ctx);
    expect(() => chineseWhispers.apply(state, a, { type: 'write', text: 'again' }, ctx)).toThrow(/already/);
    state = chineseWhispers.apply(state, c, { type: 'write', text: 'Charlie message' }, ctx);
    expect(state.phase).toBe('peek');
    const vb = chineseWhispers.view(state, b) as { incoming: string; chains: number[] };
    expect(vb.incoming).toBe('Alpha message'); // b receives a's chain
    expect(vb.chains).toEqual([1, 1, 1]);
    expect(() => chineseWhispers.apply(state, b, { type: 'write', text: 'x' }, ctx)).toThrow(/Memorise/);
    state = chineseWhispers.tick!(state, ctx.advance(4100)) as WhispersState;
    expect(state.phase).toBe('write');
    expect((chineseWhispers.view(state, b) as { incoming: string | null }).incoming).toBeNull();
  });

  it('fills missing lines, reveals, and scores votes for funniest lines', () => {
    let { state, ctx } = start(chineseWhispers, P(3), { peekSeconds: 3, writeSeconds: 15 });
    let guard = 0;
    while (state.phase !== 'reveal' && guard++ < 20) state = chineseWhispers.tick!(state, ctx.advance(16_000)) as WhispersState;
    expect(state.chains.every((ch) => ch.length === 3)).toBe(true);
    const [a, b, c] = state.players as [string, string, string];
    const lineOfB = state.chains.flatMap((ch, i) => ch.map((l, j) => ({ l, i, j }))).find((x) => x.l.author === b)!;
    expect(() => chineseWhispers.apply(state, b, { type: 'vote', chain: lineOfB.i, step: lineOfB.j }, ctx)).toThrow(/own/);
    state = chineseWhispers.apply(state, a, { type: 'vote', chain: lineOfB.i, step: lineOfB.j }, ctx);
    state = chineseWhispers.apply(state, c, { type: 'vote', chain: lineOfB.i, step: lineOfB.j }, ctx);
    const lineOfA = state.chains.flatMap((ch, i) => ch.map((l, j) => ({ l, i, j }))).find((x) => x.l.author === a)!;
    state = chineseWhispers.apply(state, b, { type: 'vote', chain: lineOfA.i, step: lineOfA.j }, ctx);
    expect(state.phase).toBe('done');
    expect(chineseWhispers.outcome(state)?.winners).toEqual([b]);
  });
});

describe('Truth or Dare', () => {
  it('is private-only and filters custom prompts', () => {
    expect(truthOrDare.meta.privateOnly).toBe(true);
    expect(() => truthOrDare.parseConfig({ customDares: ['Say shit out loud'] })).toThrow(/blocked/);
  });

  it('choose → perform → judge, majority thumbs-down rejects', () => {
    let { state, ctx } = start(truthOrDare, P(3), { turnsEach: 1, friendsAsk: false });
    const t = state.turn!.player;
    const others = state.players.filter((p) => p !== t);
    expect(() => truthOrDare.apply(state, others[0]!, { type: 'choose', kind: 'dare' }, ctx)).toThrow(/not your turn/);
    state = truthOrDare.apply(state, t, { type: 'choose', kind: 'dare' }, ctx);
    expect(state.turn!.prompt).toBeTruthy();
    state = truthOrDare.apply(state, t, { type: 'done' }, ctx);
    expect(() => truthOrDare.apply(state, t, { type: 'judge', ok: true }, ctx)).toThrow(/own/);
    state = truthOrDare.apply(state, others[0]!, { type: 'judge', ok: false }, ctx);
    state = truthOrDare.apply(state, others[1]!, { type: 'judge', ok: false }, ctx);
    expect(state.history[0]!.accepted).toBe(false);
    expect(state.scores[t]).toBe(0);
    expect(state.turn!.player).not.toBe(t);
  });

  it('skips are limited and everyone gets their turns', () => {
    let { state, ctx } = start(truthOrDare, P(2), { turnsEach: 2, skipsEach: 1, friendsAsk: false });
    let guard = 0;
    while (state.phase !== 'done' && guard++ < 20) {
      const p = state.turn!.player;
      state = truthOrDare.apply(state, p, { type: 'choose', kind: 'truth' }, ctx);
      if (state.skipsLeft[p]! > 0) state = truthOrDare.apply(state, p, { type: 'skip' }, ctx);
      else {
        expect(() => truthOrDare.apply(state, p, { type: 'skip' }, { ...ctx, now: ctx.now })).not.toThrow(/x/);
        state = truthOrDare.apply(state, p, { type: 'done' }, ctx);
        state = truthOrDare.tick!(state, ctx.advance(13_000)) as TruthOrDareState;
      }
    }
    expect(state.phase).toBe('done');
    expect(Object.values(state.turnsTaken)).toEqual([2, 2]);
  });
});

describe('Truth or Dare: friends make up the questions', () => {
  it('asks another player, takes their words, filters bad ones, and falls back to the pack', () => {
    let { state, ctx } = start(truthOrDare, P(3), { turnsEach: 2 });
    const t = state.turn!.player;
    state = truthOrDare.apply(state, t, { type: 'choose', kind: 'truth' }, ctx);
    expect(state.phase).toBe('write');
    const asker = state.turn!.asker!;
    expect(asker).not.toBe(t);
    expect(truthOrDare.activePlayers(state)).toEqual([asker]);
    expect(() => truthOrDare.apply(state, t, { type: 'write', text: 'What do I ask myself?' }, ctx)).toThrow(/not your turn/);
    expect(() => truthOrDare.apply(state, asker, { type: 'write', text: 'Say shit out loud' }, ctx)).toThrow(/blocked/);
    const written = truthOrDare.apply(state, asker, { type: 'write', text: 'Who did you copy homework from?' }, ctx);
    expect(written.turn).toMatchObject({ prompt: 'Who did you copy homework from?', written: true });
    expect(written.phase).toBe('perform');
    expect(truthOrDare.apply(state, asker, { type: 'pack' }, ctx).turn!.prompt).toBeTruthy();
    // Nobody writes anything, or the asker walks out: the game carries on with the pack.
    expect(truthOrDare.removePlayer!(state, asker, ctx).phase).toBe('perform');
    expect((truthOrDare.tick!(state, ctx.advance(46_000)) as TruthOrDareState).phase).toBe('perform');
  });

  it('never waits for a bot to make up a question', () => {
    const { state, ctx } = start(truthOrDare, P(2).map((p, i) => ({ ...p, bot: i === 1 })), {});
    const person = { ...state, turn: { ...state.turn!, player: state.players[0]! } };
    expect(truthOrDare.apply(person, state.players[0]!, { type: 'choose', kind: 'dare' }, ctx).phase).toBe('perform');
    const bot = { ...state, turn: { ...state.turn!, player: state.players[1]! } };
    expect(truthOrDare.apply(bot, state.players[1]!, { type: 'choose', kind: 'dare' }, ctx).turn!.asker).toBe(state.players[0]);
  });
});

describe('Antakshari', () => {
  it('computes the next letter from the end of the line', () => {
    expect(nextLetter('Mere sapno ki rani kab aayegi tu')).toBe('U');
    expect(nextLetter('Kal ho naa ho!')).toBe('O');
    expect(nextLetter('Jazz')).toBe('M');
  });

  it('team sings, the other team judges, accepted lines score and set the letter', () => {
    let { state, ctx } = start(antakshari, P(4).map((p, i) => ({ ...p, team: i % 2 })), { startLetter: 'T' });
    state = { ...state, team: 0 };
    const [a1, a2] = state.teams[0];
    const [b1, b2] = state.teams[1];
    expect(() => antakshari.apply(state, b1!, { type: 'sing', line: 'Tujhe dekha to' }, ctx)).toThrow(/other team/);
    expect(() => antakshari.apply(state, a1!, { type: 'sing', line: 'Kuch kuch hota hai' }, ctx)).toThrow(/start with/);
    state = antakshari.apply(state, a2!, { type: 'sing', line: 'Tujhe dekha to ye jaana sanam' }, ctx);
    expect(state.phase).toBe('judge');
    expect(() => antakshari.apply(state, a1!, { type: 'judge', ok: true }, ctx)).toThrow(/own team/);
    state = antakshari.apply(state, b1!, { type: 'judge', ok: true }, ctx);
    state = antakshari.apply(state, b2!, { type: 'judge', ok: false }, ctx); // 1-1 tie → accepted
    expect(state.points).toEqual([10, 0]);
    expect(state.letter).toBe('M');
    expect(state.team).toBe(1);
    state = antakshari.apply(state, b1!, { type: 'sing', line: 'Mere sapno ki rani' }, ctx);
    state = antakshari.apply(state, a1!, { type: 'judge', ok: false }, ctx);
    state = antakshari.apply(state, a2!, { type: 'judge', ok: false }, ctx);
    expect(state.points).toEqual([10, 0]);
    expect(state.letter).toBe('M');
  });
});

describe('Guess the Drawing', () => {
  it('hides the word from guessers, validates strokes and scores guesses', () => {
    let { state, ctx } = start(guessTheDrawing, P(3), { difficulty: 'easy' });
    const d = state.drawer;
    const [g1, g2] = state.players.filter((p) => p !== d) as [string, string];
    expect((guessTheDrawing.view(state, g1) as { options: string[] }).options).toEqual([]);
    state = guessTheDrawing.apply(state, d, { type: 'pick', word: 0 }, ctx);
    const word = state.word;
    expect((guessTheDrawing.view(state, g1) as { word: string | null }).word).toBeNull();
    expect(() => guessTheDrawing.apply(state, g1, { type: 'stroke', id: 's1', colour: 0, width: 4, points: [[1, 1]] }, ctx)).toThrow(/Only the drawer/);
    expect(() => guessTheDrawing.parseAction({ type: 'stroke', id: 's1', colour: 0, width: 4, points: [[2000, 1]] })).toThrow();
    state = guessTheDrawing.apply(state, d, { type: 'stroke', id: 's1', colour: 1, width: 6, points: [[10, 10], [20, 20]] }, ctx);
    state = guessTheDrawing.apply(state, d, { type: 'stroke', id: 's1', colour: 1, width: 6, points: [[30, 30]] }, ctx);
    expect(state.strokes).toHaveLength(1);
    expect(state.strokes[0]!.points).toHaveLength(3);
    state = guessTheDrawing.apply(state, g1, { type: 'guess', text: 'wrong guess' }, ctx);
    ctx.advance(1000);
    state = guessTheDrawing.apply(state, g1, { type: 'guess', text: word.toUpperCase() }, ctx);
    expect(state.scores[g1]).toBe(50 + 99); // guessed 1s into an 80s round
    expect(state.scores[d]).toBe(25);
    const v2 = guessTheDrawing.view(state, g2) as { guesses: { text: string; correct: boolean }[] };
    expect(v2.guesses.find((g) => g.correct)!.text).toBe('');
    expect(() => guessTheDrawing.apply(state, g1, { type: 'guess', text: word }, ctx.advance(1000))).toThrow(/already/);
    state = guessTheDrawing.apply(state, g2, { type: 'guess', text: word }, ctx.advance(1000));
    expect(state.phase).toBe('reveal');
  });

  it('reveals hint letters at 50% and 75%', () => {
    let { state, ctx } = start(guessTheDrawing, P(2), { difficulty: 'medium', drawSeconds: 40 });
    state = guessTheDrawing.apply(state, state.drawer, { type: 'pick', word: 0 }, ctx);
    state = guessTheDrawing.tick!(state, ctx.advance(20_100)) as DrawingState;
    expect(state.hints).toHaveLength(1);
    state = guessTheDrawing.tick!(state, ctx.advance(10_000)) as DrawingState;
    expect(state.hints).toHaveLength(2);
    expect(state.phase).toBe('draw');
    state = guessTheDrawing.tick!(state, ctx.advance(10_000)) as DrawingState;
    expect(state.phase).toBe('reveal');
  });
});
