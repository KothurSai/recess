import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';

/**
 * Rock Paper Scissors with best-of-N matches and a knockout bracket for 3–8 players.
 * All matches in a bracket round run concurrently; the next round is seeded from winners
 * in bracket order once every match in the round is decided. Byes advance automatically.
 */

const config = z.object({
  bestOf: z.union([z.literal(3), z.literal(5), z.literal(7)]).default(3),
  pickSeconds: z.number().int().min(3).max(30).default(10),
});
export type RpsConfig = z.infer<typeof config>;

export type Hand = 'rock' | 'paper' | 'scissors';
const action = z.object({ type: z.literal('throw'), hand: z.enum(['rock', 'paper', 'scissors']) });
export type RpsAction = z.infer<typeof action>;

export interface RpsThrow { a: Hand; b: Hand; winner: 'a' | 'b' | null }
export interface RpsMatch {
  id: string;
  a: string;
  b: string | null; // null = bye
  winsA: number;
  winsB: number;
  picks: Record<string, Hand>;
  throws: RpsThrow[];
  winner: string | null;
  deadline: number | null;
}

export interface RpsState {
  cfg: RpsConfig;
  names: Record<string, string>;
  rounds: RpsMatch[][];
  champion: string | null;
  eliminated: string[];
}

const BEATS: Record<Hand, Hand> = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
export const rpsWinner = (a: Hand, b: Hand): 'a' | 'b' | null => (a === b ? null : BEATS[a] === b ? 'a' : 'b');

export const rockPaperScissors: GameModule<RpsState, RpsAction, RpsConfig> = {
  meta: {
    id: 'rock-paper-scissors',
    name: 'Rock Paper Scissors',
    tagline: 'Best of 3, 5 or 7 — or a full knockout tournament for the whole class.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 8,
    difficulty: 'easy',
    avgMinutes: 2,
    accent: 'purple',
    rules: [
      'Rock blunts scissors, scissors cut paper, paper wraps rock.',
      'Both players throw at the same time — nobody sees your hand until both are in.',
      'Win the majority of a best-of-N match to advance.',
      'With 3+ players, it becomes a knockout bracket until one champion remains.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 8, 'Rock Paper Scissors needs 2–8 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    const s: RpsState = { cfg, names: Object.fromEntries(players.map((p) => [p.id, p.name])), rounds: [], champion: null, eliminated: [] };
    return startRound(s, order, ctx.now);
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.champion, 'The tournament is over');
    const s = structuredClone(state);
    const match = currentRound(s).find((m) => !m.winner && (m.a === playerId || m.b === playerId));
    assertGame(match, 'You have no match in progress');
    assertGame(match.picks[playerId] === undefined, 'You already threw');
    match.picks[playerId] = act.hand;
    if (match.picks[match.a] && match.picks[match.b!]) resolveThrow(match, s.cfg, ctx.now);
    return advance(s, ctx.now);
  },

  deadline(s) {
    if (s.champion) return null;
    const ds = currentRound(s).flatMap((m) => (m.winner || m.deadline === null ? [] : [m.deadline]));
    return ds.length ? Math.min(...ds) : null;
  },

  tick(state, ctx) {
    if (state.champion) return state;
    const s = structuredClone(state);
    for (const m of currentRound(s)) {
      if (m.winner || m.deadline === null || ctx.now < m.deadline) continue;
      for (const p of [m.a, m.b!]) if (!m.picks[p]) m.picks[p] = ctx.rng.pick(['rock', 'paper', 'scissors'] as const);
      resolveThrow(m, s.cfg, ctx.now);
    }
    return advance(s, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.champion) return state;
    const s = structuredClone(state);
    const m = currentRound(s).find((x) => !x.winner && (x.a === playerId || x.b === playerId));
    if (m) {
      m.winner = m.a === playerId ? m.b : m.a;
      m.deadline = null;
      s.eliminated.push(playerId);
    }
    return advance(s, ctx.now);
  },

  view(s, viewer) {
    return {
      ...s,
      rounds: s.rounds.map((round) =>
        round.map((m) => ({
          ...m,
          picks: undefined,
          thrown: Object.keys(m.picks),
          ownPick: viewer ? m.picks[viewer] ?? null : null,
        })),
      ),
    };
  },

  activePlayers: (s) =>
    s.champion ? [] : currentRound(s).flatMap((m) => (m.winner ? [] : [m.a, m.b!].filter((p) => !m.picks[p]))),

  outcome(s) {
    if (!s.champion) return null;
    // Score = rounds survived; champion gets the top score.
    const scores: Record<string, number> = Object.fromEntries(Object.keys(s.names).map((p) => [p, 0]));
    s.rounds.forEach((round, i) => round.forEach((m) => { if (m.winner) scores[m.winner] = i + 1; }));
    const final = s.rounds[s.rounds.length - 1]![0]!;
    const total = s.rounds.length > 1 ? 'tournament' : `${final.winsA}–${final.winsB}`;
    return {
      winners: [s.champion],
      draw: false,
      scores,
      summary: s.rounds.length > 1 ? `${s.names[s.champion]} wins the ${total}` : `${s.names[s.champion]} wins ${Math.max(final.winsA, final.winsB)}–${Math.min(final.winsA, final.winsB)}`,
    };
  },
};

const currentRound = (s: RpsState) => s.rounds[s.rounds.length - 1]!;

function startRound(s: RpsState, ids: string[], now: number): RpsState {
  const round: RpsMatch[] = [];
  for (let i = 0; i < ids.length; i += 2) {
    const a = ids[i]!;
    const b = ids[i + 1] ?? null;
    round.push({
      id: `r${s.rounds.length}m${i / 2}`,
      a,
      b,
      winsA: 0,
      winsB: 0,
      picks: {},
      throws: [],
      winner: b === null ? a : null,
      deadline: b === null ? null : now + s.cfg.pickSeconds * 1000,
    });
  }
  s.rounds.push(round);
  return s;
}

function resolveThrow(m: RpsMatch, cfg: RpsConfig, now: number) {
  const a = m.picks[m.a]!;
  const b = m.picks[m.b!]!;
  const w = rpsWinner(a, b);
  m.throws.push({ a, b, winner: w });
  if (w === 'a') m.winsA++;
  if (w === 'b') m.winsB++;
  m.picks = {};
  const need = Math.ceil(cfg.bestOf / 2);
  if (m.winsA >= need) m.winner = m.a;
  else if (m.winsB >= need) m.winner = m.b;
  m.deadline = m.winner ? null : now + cfg.pickSeconds * 1000;
}

function advance(s: RpsState, now: number): RpsState {
  const round = currentRound(s);
  for (const m of round) {
    if (m.winner && m.b !== null) {
      const loser = m.winner === m.a ? m.b : m.a;
      if (!s.eliminated.includes(loser)) s.eliminated.push(loser);
    }
  }
  if (!round.every((m) => m.winner)) return s;
  const winners = round.map((m) => m.winner!);
  if (winners.length === 1) {
    s.champion = winners[0]!;
    return s;
  }
  return startRound(s, winners, now);
}
