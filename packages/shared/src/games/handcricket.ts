import { z } from 'zod';
import { assertGame, GameError, type GameModule, type PlayerRef } from '../engine.js';
import { parseWith } from './util.js';

/**
 * Hand Cricket — the playground classic.
 *
 * State machine:
 *   toss-call   → the toss caller picks odd/even
 *   toss-throw  → both captains throw 0–6 simultaneously; parity of the sum decides the toss
 *   toss-choice → toss winner elects to bat or bowl
 *   play        → each ball the current batter and bowler pick 0–6 simultaneously
 *                 same number = OUT, otherwise batter scores their number
 *   break       → short pause between innings (3s), then innings 2 chases target
 *   done
 *
 * Teams: players are split into two sides (1v1 by default; up to 3v3).
 * Batters rotate when out; bowlers rotate every over (6 balls).
 * Picks are hidden from everyone until both are in. Missing picks on timeout
 * are filled with a server-random number so a stalled player cannot freeze a match.
 */

const config = z.object({
  /** Overs per innings. 0 = unlimited (play until all out). */
  overs: z.number().int().min(0).max(10).default(2),
  /** Lives each batter has before they are out for good. */
  wicketsPerPlayer: z.number().int().min(1).max(3).default(1),
  /** Seconds each player has to throw. */
  pickSeconds: z.number().int().min(3).max(30).default(10),
});
export type HandCricketConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('call'), call: z.enum(['odd', 'even']) }),
  z.object({ type: z.literal('throw'), n: z.number().int().min(0).max(6) }),
  z.object({ type: z.literal('choose'), choice: z.enum(['bat', 'bowl']) }),
]);
export type HandCricketAction = z.infer<typeof action>;

export interface Ball { batter: string; bowler: string; bat: number; bowl: number; runs: number; out: boolean }

export interface Innings {
  team: 0 | 1;
  runs: number;
  wickets: number;
  balls: number;
  batterIdx: number;
  livesUsed: number;
  bowlerIdx: number;
  log: Ball[];
}

export interface HandCricketState {
  cfg: HandCricketConfig;
  names: Record<string, string>;
  teams: [string[], string[]];
  phase: 'toss-call' | 'toss-throw' | 'toss-choice' | 'play' | 'break' | 'done';
  toss: { caller: string; call: 'odd' | 'even' | null; throws: Record<string, number>; winner: string | null; sum: number | null; choice: 'bat' | 'bowl' | null };
  innings: Innings[];
  /** Secret picks for the current ball / toss throw. Never sent to clients before reveal. */
  picks: Record<string, number>;
  lastBall: Ball | null;
  deadline: number | null;
  result: { winnerTeam: 0 | 1 | null; text: string } | null;
}

const BREAK_MS = 3500;

export const handCricket: GameModule<HandCricketState, HandCricketAction, HandCricketConfig> = {
  meta: {
    id: 'hand-cricket',
    name: 'Hand Cricket',
    tagline: 'Odd or even? Throw your fingers, chase the target, don’t match the bowler.',
    category: 'playground',
    minPlayers: 2,
    maxPlayers: 6,
    teams: true,
    difficulty: 'easy',
    avgMinutes: 5,
    accent: 'orange',
    rules: [
      'Toss: one captain calls odd or even, both captains throw 0–6. The parity of the total decides who wins the toss.',
      'The toss winner chooses to bat or bowl first.',
      'Each ball, the batter and bowler throw a number 0–6 at the same time.',
      'Different numbers: the batter scores the number they threw. Same number: OUT!',
      'Bowlers change every over. The second side chases the first side’s total + 1.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 6, 'Hand Cricket needs 2–6 players');
    const teams = splitTeams(players, ctx.rng.shuffle.bind(ctx.rng));
    const caller = ctx.rng.pick([teams[0][0]!, teams[1][0]!]);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      teams,
      phase: 'toss-call',
      toss: { caller, call: null, throws: {}, winner: null, sum: null, choice: null },
      innings: [],
      picks: {},
      lastBall: null,
      deadline: ctx.now + cfg.pickSeconds * 1000,
      result: null,
    };
  },

  apply(state, playerId, act, ctx) {
    const s = structuredClone(state);
    switch (s.phase) {
      case 'toss-call': {
        assertGame(act.type === 'call', 'Waiting for the toss call');
        assertGame(playerId === s.toss.caller, 'The other captain is calling the toss');
        s.toss.call = act.call;
        s.phase = 'toss-throw';
        s.deadline = ctx.now + s.cfg.pickSeconds * 1000;
        return s;
      }
      case 'toss-throw': {
        assertGame(act.type === 'throw', 'Throw your fingers for the toss');
        const captains = [s.teams[0][0]!, s.teams[1][0]!];
        assertGame(captains.includes(playerId), 'Only captains throw for the toss');
        assertGame(s.toss.throws[playerId] === undefined, 'You already threw');
        s.toss.throws[playerId] = act.n;
        return captains.every((c) => s.toss.throws[c] !== undefined) ? resolveToss(s, ctx.now) : s;
      }
      case 'toss-choice': {
        assertGame(act.type === 'choose', 'Waiting for the toss winner to choose');
        assertGame(playerId === s.toss.winner, 'Only the toss winner chooses');
        return startInnings(chooseFirst(s, act.choice), 0, ctx.now);
      }
      case 'play': {
        assertGame(act.type === 'throw', 'Throw a number from 0 to 6');
        const inn = s.innings[s.innings.length - 1]!;
        const { batter, bowler } = currentPair(s, inn);
        assertGame(playerId === batter || playerId === bowler, 'You are not on strike or bowling this ball');
        assertGame(s.picks[playerId] === undefined, 'You already threw for this ball');
        s.picks[playerId] = act.n;
        return s.picks[batter] !== undefined && s.picks[bowler] !== undefined ? resolveBall(s, ctx.now) : s;
      }
      default:
        throw new GameError('Nothing to do right now');
    }
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    switch (s.phase) {
      case 'toss-call':
        s.toss.call = ctx.rng.pick(['odd', 'even'] as const);
        s.phase = 'toss-throw';
        s.deadline = ctx.now + s.cfg.pickSeconds * 1000;
        return s;
      case 'toss-throw':
        for (const c of [s.teams[0][0]!, s.teams[1][0]!]) if (s.toss.throws[c] === undefined) s.toss.throws[c] = ctx.rng.int(0, 6);
        return resolveToss(s, ctx.now);
      case 'toss-choice':
        return startInnings(chooseFirst(s, ctx.rng.pick(['bat', 'bowl'] as const)), 0, ctx.now);
      case 'play': {
        const inn = s.innings[s.innings.length - 1]!;
        const { batter, bowler } = currentPair(s, inn);
        for (const p of [batter, bowler]) if (s.picks[p] === undefined) s.picks[p] = ctx.rng.int(0, 6);
        return resolveBall(s, ctx.now);
      }
      case 'break':
        return startInnings(s, 1, ctx.now);
    }
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done') return state;
    const s = structuredClone(state);
    const found = s.teams[0].includes(playerId) ? 0 : s.teams[1].includes(playerId) ? 1 : -1;
    if (found < 0) return s;
    const t = found as 0 | 1;
    const remaining = s.teams[t].filter((p) => p !== playerId);
    if (remaining.length === 0) {
      const winner = (1 - t) as 0 | 1;
      s.phase = 'done';
      s.deadline = null;
      s.result = { winnerTeam: winner, text: `${teamName(s, winner)} win — opponents left the match` };
      return s;
    }
    s.teams[t] = remaining;
    // Keep rotation indexes in range; restart the current ball cleanly.
    for (const inn of s.innings) {
      inn.batterIdx %= s.teams[inn.team].length;
      inn.bowlerIdx %= s.teams[(1 - inn.team) as 0 | 1].length;
    }
    if (s.toss.caller === playerId) s.toss.caller = remaining[0]!;
    if (s.toss.winner === playerId) s.toss.winner = remaining[0]!;
    s.picks = {};
    if (s.deadline !== null) s.deadline = ctx.now + s.cfg.pickSeconds * 1000;
    return s;
  },

  view(s, viewer) {
    // Hide the content of pending picks; show who has thrown.
    const thrown = Object.keys(s.picks);
    const ownPick = viewer !== null ? s.picks[viewer] : undefined;
    const tossThrown = Object.keys(s.toss.throws);
    const tossRevealed = s.phase !== 'toss-throw' && s.phase !== 'toss-call';
    const inn = s.innings[s.innings.length - 1];
    const pair = s.phase === 'play' && inn ? currentPair(s, inn) : null;
    return {
      ...s,
      picks: undefined,
      thrown,
      ownPick: ownPick ?? null,
      toss: {
        ...s.toss,
        throws: tossRevealed ? s.toss.throws : Object.fromEntries(tossThrown.map((p) => [p, p === viewer ? s.toss.throws[p] : -1])),
      },
      batter: pair?.batter ?? null,
      bowler: pair?.bowler ?? null,
      target: s.innings.length === 2 ? s.innings[0]!.runs + 1 : null,
      ballsPerInnings: s.cfg.overs ? s.cfg.overs * 6 : null,
      wicketsPerInnings: inn ? s.teams[inn.team].length * s.cfg.wicketsPerPlayer : null,
    };
  },

  activePlayers(s) {
    switch (s.phase) {
      case 'toss-call':
        return [s.toss.caller];
      case 'toss-throw':
        return [s.teams[0][0]!, s.teams[1][0]!].filter((c) => s.toss.throws[c] === undefined);
      case 'toss-choice':
        return s.toss.winner ? [s.toss.winner] : [];
      case 'play': {
        const { batter, bowler } = currentPair(s, s.innings[s.innings.length - 1]!);
        return [batter, bowler].filter((p) => s.picks[p] === undefined);
      }
      default:
        return [];
    }
  },

  outcome(s) {
    if (s.phase !== 'done' || !s.result) return null;
    const all = [...s.teams[0], ...s.teams[1]];
    const runs: Record<string, number> = Object.fromEntries(all.map((p) => [p, 0]));
    const stats: Record<string, Record<string, number>> = Object.fromEntries(all.map((p) => [p, { runs: 0, wickets: 0, sixes: 0, ducks: 0 }]));
    for (const inn of s.innings)
      for (const b of inn.log) {
        if (stats[b.batter]) {
          stats[b.batter]!.runs! += b.runs;
          runs[b.batter]! += b.runs;
          if (b.runs === 6) stats[b.batter]!.sixes! += 1;
        }
        if (b.out && stats[b.bowler]) stats[b.bowler]!.wickets! += 1;
      }
    const w = s.result.winnerTeam;
    return {
      winners: w === null ? [] : s.teams[w],
      draw: w === null,
      scores: runs,
      summary: s.result.text,
      stats,
    };
  },
};

function splitTeams(players: PlayerRef[], shuffle: (p: PlayerRef[]) => PlayerRef[]): [string[], string[]] {
  const explicit = players.every((p) => p.team === 0 || p.team === 1);
  const t0 = explicit ? players.filter((p) => p.team === 0) : [];
  const t1 = explicit ? players.filter((p) => p.team === 1) : [];
  if (explicit && t0.length > 0 && t1.length > 0) return [t0.map((p) => p.id), t1.map((p) => p.id)];
  const order = shuffle(players);
  const a: string[] = [];
  const b: string[] = [];
  order.forEach((p, i) => (i % 2 === 0 ? a : b).push(p.id));
  return [a, b];
}

const teamName = (s: HandCricketState, t: 0 | 1) =>
  s.teams[t].length === 1 ? s.names[s.teams[t][0]!] ?? 'Player' : `Team ${s.names[s.teams[t][0]!] ?? t + 1}`;

function currentPair(s: HandCricketState, inn: Innings) {
  const bat = s.teams[inn.team];
  const bowl = s.teams[(1 - inn.team) as 0 | 1];
  return { batter: bat[inn.batterIdx % bat.length]!, bowler: bowl[inn.bowlerIdx % bowl.length]! };
}

function resolveToss(s: HandCricketState, now: number): HandCricketState {
  const sum = Object.values(s.toss.throws).reduce((a, b) => a + b, 0);
  const parity = sum % 2 === 0 ? 'even' : 'odd';
  const callerTeam = s.teams[0][0] === s.toss.caller ? 0 : 1;
  const winnerCaptain = parity === s.toss.call ? s.toss.caller : s.teams[(1 - callerTeam) as 0 | 1][0]!;
  s.toss.sum = sum;
  s.toss.winner = winnerCaptain;
  s.phase = 'toss-choice';
  s.deadline = now + s.cfg.pickSeconds * 1000;
  return s;
}

function chooseFirst(s: HandCricketState, choice: 'bat' | 'bowl'): HandCricketState {
  s.toss.choice = choice;
  const winnerTeam = s.teams[0][0] === s.toss.winner ? 0 : 1;
  const battingFirst = (choice === 'bat' ? winnerTeam : 1 - winnerTeam) as 0 | 1;
  s.innings = [{ team: battingFirst, runs: 0, wickets: 0, balls: 0, batterIdx: 0, livesUsed: 0, bowlerIdx: 0, log: [] }];
  return s;
}

function startInnings(s: HandCricketState, idx: 0 | 1, now: number): HandCricketState {
  if (idx === 1) {
    const first = s.innings[0]!;
    s.innings.push({ team: (1 - first.team) as 0 | 1, runs: 0, wickets: 0, balls: 0, batterIdx: 0, livesUsed: 0, bowlerIdx: 0, log: [] });
  }
  s.phase = 'play';
  s.picks = {};
  s.deadline = now + s.cfg.pickSeconds * 1000;
  return s;
}

function resolveBall(s: HandCricketState, now: number): HandCricketState {
  const inn = s.innings[s.innings.length - 1]!;
  const { batter, bowler } = currentPair(s, inn);
  const bat = s.picks[batter]!;
  const bowl = s.picks[bowler]!;
  const out = bat === bowl;
  const runs = out ? 0 : bat;
  const ball: Ball = { batter, bowler, bat, bowl, runs, out };
  inn.log.push(ball);
  inn.balls += 1;
  inn.runs += runs;
  s.lastBall = ball;
  s.picks = {};

  if (out) {
    inn.wickets += 1;
    inn.livesUsed += 1;
    if (inn.livesUsed >= s.cfg.wicketsPerPlayer) {
      inn.batterIdx += 1;
      inn.livesUsed = 0;
    }
  }
  if (inn.balls % 6 === 0) inn.bowlerIdx += 1;

  const maxWickets = s.teams[inn.team].length * s.cfg.wicketsPerPlayer;
  const maxBalls = s.cfg.overs ? s.cfg.overs * 6 : Infinity;
  const target = s.innings.length === 2 ? s.innings[0]!.runs + 1 : Infinity;
  const allOut = inn.wickets >= maxWickets;
  const oversDone = inn.balls >= maxBalls;
  const chased = inn.runs >= target;

  if (s.innings.length === 1 && (allOut || oversDone)) {
    s.phase = 'break';
    s.deadline = now + BREAK_MS;
    return s;
  }
  if (s.innings.length === 2 && (allOut || oversDone || chased)) {
    const first = s.innings[0]!;
    s.phase = 'done';
    s.deadline = null;
    if (inn.runs > first.runs) {
      const left = maxWickets - inn.wickets;
      s.result = { winnerTeam: inn.team, text: `${teamName(s, inn.team)} won by ${left} wicket${left === 1 ? '' : 's'}` };
    } else if (inn.runs < first.runs) {
      const by = first.runs - inn.runs;
      s.result = { winnerTeam: first.team, text: `${teamName(s, first.team)} won by ${by} run${by === 1 ? '' : 's'}` };
    } else {
      s.result = { winnerTeam: null, text: `Match tied on ${inn.runs}` };
    }
    return s;
  }
  s.deadline = now + s.cfg.pickSeconds * 1000;
  return s;
}
