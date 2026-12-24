import { describe, expect, it } from 'vitest';
import { handCricket, type HandCricketState } from './handcricket.js';
import { rockPaperScissors, rpsWinner, type RpsState } from './rps.js';
import { dumbCharades, guessMatches, promptShape, type CharadesState } from './charades.js';
import { CHARADES_PACKS } from '../data/charades.js';
import { P, start } from './test-helpers.js';

/** Drive a hand-cricket match past the toss with `p1` batting first. */
function pastToss(seed = 3) {
  let { state, ctx } = start(handCricket, P(2), { overs: 1, wicketsPerPlayer: 1 }, seed);
  const caller = state.toss.caller;
  state = handCricket.apply(state, caller, { type: 'call', call: 'even' }, ctx);
  state = handCricket.apply(state, 'p1', { type: 'throw', n: 2 }, ctx);
  state = handCricket.apply(state, 'p2', { type: 'throw', n: 2 }, ctx); // sum 4 = even → caller wins
  expect(state.toss.winner).toBe(caller);
  state = handCricket.apply(state, caller, { type: 'choose', choice: 'bat' }, ctx);
  return { state, ctx, batter: caller, bowler: caller === 'p1' ? 'p2' : 'p1' };
}

describe('Hand Cricket', () => {
  it('runs the odd/even toss and lets the winner choose', () => {
    const { state, batter } = pastToss();
    expect(state.phase).toBe('play');
    const v = handCricket.view(state, null) as { batter: string };
    expect(v.batter).toBe(batter);
  });

  it('scores runs, detects wickets, switches innings and computes target', () => {
    let { state, ctx, batter, bowler } = pastToss();
    const ball = (bat: number, bowl: number) => {
      state = handCricket.apply(state, batter, { type: 'throw', n: bat }, ctx);
      state = handCricket.apply(state, bowler, { type: 'throw', n: bowl }, ctx);
    };
    ball(6, 2); ball(4, 1); ball(3, 3); // out after 10 runs
    expect(state.innings[0]!.runs).toBe(10);
    expect(state.phase).toBe('break');
    state = handCricket.tick!(state, ctx.advance(4000));
    expect(state.phase).toBe('play');
    expect((handCricket.view(state, null) as { target: number }).target).toBe(11);
    [batter, bowler] = [bowler, batter];
    ball(6, 1); ball(5, 2); // 11 → chased
    expect(state.phase).toBe('done');
    const out = handCricket.outcome(state)!;
    expect(out.winners).toEqual([batter]);
    expect(out.summary).toMatch(/won by 1 wicket/);
    expect(out.stats?.[batter]?.sixes).toBe(1);
  });

  it('ends the innings when overs run out and declares a tie on equal scores', () => {
    let { state, ctx, batter, bowler } = pastToss();
    const ball = (bat: number, bowl: number) => {
      state = handCricket.apply(state, batter, { type: 'throw', n: bat }, ctx);
      state = handCricket.apply(state, bowler, { type: 'throw', n: bowl }, ctx);
    };
    for (let i = 0; i < 6; i++) ball(1, 0);
    expect(state.phase).toBe('break');
    state = handCricket.tick!(state, ctx.advance(4000));
    [batter, bowler] = [bowler, batter];
    for (let i = 0; i < 6; i++) ball(1, 0);
    expect(handCricket.outcome(state)).toMatchObject({ draw: true, summary: 'Match tied on 6' });
  });

  it('hides pending picks from the opponent and rejects double throws', () => {
    let { state, ctx, batter, bowler } = pastToss();
    state = handCricket.apply(state, batter, { type: 'throw', n: 5 }, ctx);
    const opp = handCricket.view(state, bowler) as { ownPick: number | null; thrown: string[]; picks?: unknown };
    expect(opp.ownPick).toBeNull();
    expect(opp.thrown).toEqual([batter]);
    expect(opp.picks).toBeUndefined();
    expect(JSON.stringify(opp)).not.toContain('"n":5');
    expect((handCricket.view(state, batter) as { ownPick: number }).ownPick).toBe(5);
    expect(() => handCricket.apply(state, batter, { type: 'throw', n: 1 }, ctx)).toThrow(/already/);
    expect(() => handCricket.parseAction({ type: 'throw', n: 7 })).toThrow();
  });

  it('auto-throws for idle players on timeout using server randomness', () => {
    let { state, ctx } = pastToss();
    state = handCricket.tick!(state, ctx.advance(11_000));
    expect(state.innings[0]!.balls).toBe(1);
  });

  it('only the toss caller can call and only the toss winner can choose', () => {
    let { state, ctx } = start(handCricket, P(2));
    const other = state.toss.caller === 'p1' ? 'p2' : 'p1';
    expect(() => handCricket.apply(state, other, { type: 'call', call: 'odd' }, ctx)).toThrow(/calling/);
    state = handCricket.apply(state, state.toss.caller, { type: 'call', call: 'odd' }, ctx);
    state = handCricket.apply(state, 'p1', { type: 'throw', n: 1 }, ctx);
    state = handCricket.apply(state, 'p2', { type: 'throw', n: 1 }, ctx);
    const loser = state.toss.winner === 'p1' ? 'p2' : 'p1';
    expect(() => handCricket.apply(state, loser, { type: 'choose', choice: 'bat' }, ctx)).toThrow(/toss winner/);
  });

  it('supports team play with batter rotation', () => {
    const players = P(4).map((p, i) => ({ ...p, team: i % 2 }));
    let { state, ctx } = start(handCricket, players, { overs: 0, wicketsPerPlayer: 1 });
    expect(state.teams[0]).toEqual(['p1', 'p3']);
    state = handCricket.tick!(state, ctx.advance(11_000)); // auto call
    state = handCricket.tick!(state, ctx.advance(11_000)); // auto throws
    state = handCricket.tick!(state, ctx.advance(11_000)); // auto choice
    expect(state.phase).toBe('play');
    const inn = state.innings[0]!;
    const v = handCricket.view(state, null) as { batter: string; bowler: string; wicketsPerInnings: number };
    expect(v.wicketsPerInnings).toBe(2);
    state = handCricket.apply(state, v.batter, { type: 'throw', n: 2 }, ctx);
    state = handCricket.apply(state, v.bowler, { type: 'throw', n: 2 }, ctx);
    const v2 = handCricket.view(state, null) as { batter: string };
    expect(v2.batter).not.toBe(v.batter);
    expect(state.teams[inn.team]).toContain(v2.batter);
  });

  it('awards the match when a whole team leaves', () => {
    const { state, ctx } = pastToss();
    const s = handCricket.removePlayer!(state, 'p1', ctx) as HandCricketState;
    expect(handCricket.outcome(s)?.winners).toEqual(['p2']);
  });
});

describe('Rock Paper Scissors', () => {
  it('knows the rules', () => {
    expect(rpsWinner('rock', 'scissors')).toBe('a');
    expect(rpsWinner('rock', 'paper')).toBe('b');
    expect(rpsWinner('paper', 'paper')).toBeNull();
  });

  it('plays a best-of-3 with a draw throw in between', () => {
    let { state, ctx } = start(rockPaperScissors, P(2), { bestOf: 3 });
    const m = () => state.rounds[0]![0]!;
    const [a, b] = [m().a, m().b!];
    const t = (ha: 'rock' | 'paper' | 'scissors', hb: 'rock' | 'paper' | 'scissors') => {
      state = rockPaperScissors.apply(state, a, { type: 'throw', hand: ha }, ctx);
      state = rockPaperScissors.apply(state, b, { type: 'throw', hand: hb }, ctx);
    };
    t('rock', 'rock');
    t('rock', 'scissors');
    expect(state.champion).toBeNull();
    t('paper', 'rock');
    expect(state.champion).toBe(a);
    expect(rockPaperScissors.outcome(state)?.summary).toMatch(/2–0/);
  });

  it('hides a thrown hand until both are in', () => {
    let { state, ctx } = start(rockPaperScissors, P(2));
    const a = state.rounds[0]![0]!.a;
    const b = state.rounds[0]![0]!.b!;
    state = rockPaperScissors.apply(state, a, { type: 'throw', hand: 'paper' }, ctx);
    const v = rockPaperScissors.view(state, b) as RpsState & { rounds: { ownPick: string | null; thrown: string[] }[][] };
    expect(v.rounds[0]![0]!.ownPick).toBeNull();
    expect(JSON.stringify(v)).not.toContain('paper');
    expect(() => rockPaperScissors.apply(state, a, { type: 'throw', hand: 'rock' }, ctx)).toThrow(/already/);
  });

  it('runs a 5-player knockout with a bye to a single champion', () => {
    let { state, ctx } = start(rockPaperScissors, P(5), { bestOf: 3, pickSeconds: 5 });
    expect(state.rounds[0]).toHaveLength(3);
    expect(state.rounds[0]![2]!.b).toBeNull();
    let guard = 0;
    while (!state.champion && guard++ < 200) state = rockPaperScissors.tick!(state, ctx.advance(5_001));
    expect(state.champion).not.toBeNull();
    expect(state.rounds.length).toBe(3);
    expect(state.eliminated).toHaveLength(4);
    expect(rockPaperScissors.outcome(state)?.winners).toEqual([state.champion]);
  });

  it('rejects throws from eliminated players and forfeits advance the opponent', () => {
    let { state, ctx } = start(rockPaperScissors, P(4));
    const m0 = state.rounds[0]![0]!;
    state = rockPaperScissors.removePlayer!(state, m0.a, ctx);
    expect(state.rounds[0]![0]!.winner).toBe(m0.b);
    expect(() => rockPaperScissors.apply(state, m0.a, { type: 'throw', hand: 'rock' }, ctx)).toThrow(/no match/);
  });
});

describe('Dumb Charades', () => {
  it('matches guesses leniently and shapes prompts', () => {
    expect(guessMatches('the lion king', 'The Lion King')).toBe(true);
    expect(guessMatches('lionking', 'The Lion King')).toBe(true);
    expect(guessMatches('lion', 'The Lion King')).toBe(false);
    expect(promptShape('Zindagi Na Milegi Dobara')).toEqual([7, 2, 6, 6]);
  });

  it('keeps the prompt secret from everyone but the actor', () => {
    const { state } = start(dumbCharades, P(3));
    const actor = state.turn!.actor;
    const other = Object.keys(state.names).find((p) => p !== actor)!;
    expect((dumbCharades.view(state, actor) as CharadesState).turn!.prompt).toBe(state.turn!.prompt);
    const ov = dumbCharades.view(state, other) as { turn: { prompt: string | null; shape: number[] } };
    expect(ov.turn.prompt).toBeNull();
    expect(ov.turn.shape.length).toBeGreaterThan(0);
  });

  it('solo mode: correct guess scores guesser and actor, then rotates', () => {
    let { state, ctx } = start(dumbCharades, P(3), { pack: 'animals' });
    const actor = state.turn!.actor;
    const guesser = Object.keys(state.names).find((p) => p !== actor)!;
    expect(() => dumbCharades.apply(state, guesser, { type: 'guess', text: 'x' }, ctx)).toThrow(/Wait/);
    state = dumbCharades.apply(state, actor, { type: 'start' }, ctx);
    expect(() => dumbCharades.apply(state, actor, { type: 'guess', text: state.turn!.prompt }, ctx)).toThrow(/own prompt/);
    state = dumbCharades.apply(state, guesser, { type: 'guess', text: 'definitely wrong' }, ctx);
    ctx.advance(1000);
    state = dumbCharades.apply(state, guesser, { type: 'guess', text: state.turn!.prompt.toUpperCase() }, ctx);
    expect(state.phase).toBe('reveal');
    expect(state.points[guesser]).toBe(10); // solved straight away
    expect(state.points[actor]).toBe(3);
    state = dumbCharades.tick!(state, ctx.advance(5000));
    expect(state.turn!.actor).not.toBe(actor);
  });

  it('teams mode: only teammates may guess', () => {
    const players = P(4).map((p, i) => ({ ...p, team: i % 2 }));
    let { state, ctx } = start(dumbCharades, players, { mode: 'teams' });
    const actor = state.turn!.actor;
    const team = state.teams!.findIndex((t) => t.includes(actor));
    const mate = state.teams![team]!.find((p) => p !== actor)!;
    const rival = state.teams![1 - team]![0]!;
    state = dumbCharades.apply(state, actor, { type: 'start' }, ctx);
    expect(() => dumbCharades.apply(state, rival, { type: 'guess', text: 'x' }, ctx)).toThrow(/teammates/);
    state = dumbCharades.apply(state, mate, { type: 'guess', text: state.turn!.prompt }, ctx);
    expect(state.teamPoints[team]).toBe(3); // quick solve bonus
  });

  it('clues accept only board tokens; skips are limited', () => {
    let { state, ctx } = start(dumbCharades, P(2), { skipsPerTurn: 1 });
    const actor = state.turn!.actor;
    state = dumbCharades.apply(state, actor, { type: 'start' }, ctx);
    state = dumbCharades.apply(state, actor, { type: 'clue', tokens: ['movie', 'words-3', '🦁'] }, ctx);
    expect(state.turn!.clues).toHaveLength(1);
    expect(() => dumbCharades.apply(state, actor, { type: 'clue', tokens: ['lion'] }, ctx)).toThrow(/emoji/);
    const before = state.turn!.prompt;
    state = dumbCharades.apply(state, actor, { type: 'skip' }, ctx);
    expect(state.turn!.prompt).not.toBe(before);
    expect(() => dumbCharades.apply(state, actor, { type: 'skip' }, ctx)).toThrow(/No skips/);
  });

  it('finishes after every player has acted and never repeats prompts', () => {
    let { state, ctx } = start(dumbCharades, P(3), { pack: 'objects', turnSeconds: 30 });
    let guard = 0;
    while (state.phase !== 'done' && guard++ < 50) state = dumbCharades.tick!(state, ctx.advance(31_000));
    expect(state.phase).toBe('done');
    expect(state.history).toHaveLength(3);
    expect(new Set(state.history.map((h) => h.prompt)).size).toBe(3);
    for (const h of state.history) expect((CHARADES_PACKS.objects.prompts as readonly string[]).includes(h.prompt)).toBe(true);
    expect(dumbCharades.outcome(state)?.draw).toBe(true);
  });
});
