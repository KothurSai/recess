import { z } from 'zod';
import { assertGame, normalizeText, type GameModule } from '../engine.js';
import { dealer } from '../deal.js';
import { parseWith } from './util.js';

/**
 * Name Place Animal Thing.
 *
 * Round flow:
 *   answering → every player fills one answer per category for a server-drawn letter
 *               and locks in. With "Stop!" enabled, the first player to lock a full
 *               sheet starts a 10-second countdown for everyone else.
 *   review    → answers are revealed. Players may challenge any answer they think is bogus;
 *               an answer is struck when a majority of the *other* players challenge it.
 *               The host is the referee and can force any answer valid or invalid.
 *   results   → round scores shown; next round starts after a short pause.
 *
 * Scoring per answer: unique valid = 10, valid but shared with someone else = 5,
 * blank / wrong letter / struck = 0.
 */

export const DEFAULT_NPAT_CATEGORIES = ['Name', 'Place', 'Animal', 'Thing'];
export const SUGGESTED_NPAT_CATEGORIES = ['Food', 'Movie', 'Brand', 'Colour', 'Profession', 'Sport', 'Song', 'Fruit', 'Country', 'Celebrity'];
const EASY_LETTERS = 'ABCDEFGHIJKLMNOPRSTUW'.split('');
const ALL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const config = z.object({
  rounds: z.number().int().min(1).max(10).default(3),
  categories: z
    .array(z.string().trim().min(1).max(20).regex(/^[\p{L}\p{N} '&-]+$/u, 'letters and numbers only'))
    .min(2)
    .max(8)
    .default(DEFAULT_NPAT_CATEGORIES),
  roundSeconds: z.number().int().min(20).max(180).default(60),
  reviewSeconds: z.number().int().min(10).max(120).default(40),
  stopEnabled: z.boolean().default(true),
  includeHardLetters: z.boolean().default(false),
});
export type NpatConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('submit'), answers: z.array(z.string().max(40)).max(8) }),
  z.object({ type: z.literal('challenge'), player: z.string().max(64), cat: z.number().int().min(0).max(7), on: z.boolean() }),
  z.object({ type: z.literal('referee'), player: z.string().max(64), cat: z.number().int().min(0).max(7), verdict: z.enum(['valid', 'invalid', 'clear']) }),
  z.object({ type: z.literal('done-review') }),
]);
export type NpatAction = z.infer<typeof action>;

export interface NpatRound {
  letter: string;
  answers: Record<string, string[]>;
  /** challenges[owner][cat] = list of challenger ids */
  challenges: Record<string, string[][]>;
  /** referee[owner][cat] = forced verdict */
  referee: Record<string, ('valid' | 'invalid' | null)[]>;
  reviewDone: string[];
  scores: Record<string, number[]> | null;
}

export interface NpatState {
  cfg: NpatConfig;
  names: Record<string, string>;
  players: string[];
  phase: 'answering' | 'review' | 'results' | 'done';
  round: number;
  rounds: NpatRound[];
  usedLetters: string[];
  stopCalledBy: string | null;
  deadline: number | null;
  totals: Record<string, number>;
}

const RESULTS_MS = 6000;
const STOP_MS = 10000;

export function autoValid(answer: string | undefined, letter: string): boolean {
  if (!answer) return false;
  const n = normalizeText(answer).replace(/^(the|a|an) /, '');
  return n.length >= 2 && n[0] === letter.toLowerCase() && /[a-z]/.test(n);
}

/** Compute per-answer scores for a round. Exported for tests and UI previews. */
export function scoreRound(round: NpatRound, players: string[], categories: number): Record<string, number[]> {
  const isValid = (p: string, c: number) => {
    const forced = round.referee[p]?.[c] ?? null;
    if (forced) return forced === 'valid';
    if (!autoValid(round.answers[p]?.[c], round.letter)) return false;
    const challengers = round.challenges[p]?.[c] ?? [];
    const others = players.filter((x) => x !== p).length;
    return challengers.length * 2 <= others; // struck only with a strict majority of others
  };
  const out: Record<string, number[]> = {};
  for (const p of players) out[p] = Array(categories).fill(0);
  for (let c = 0; c < categories; c++) {
    const groups = new Map<string, string[]>();
    for (const p of players) {
      if (!isValid(p, c)) continue;
      const key = normalizeText(round.answers[p]![c]!).replace(/^(the|a|an) /, '');
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
    for (const owners of groups.values()) for (const p of owners) out[p]![c] = owners.length > 1 ? 5 : 10;
  }
  return out;
}

export const namePlaceAnimalThing: GameModule<NpatState, NpatAction, NpatConfig> = {
  meta: {
    id: 'name-place-animal-thing',
    name: 'Name Place Animal Thing',
    tagline: 'One letter. Four boxes. Sixty seconds. Pens down when someone shouts STOP!',
    category: 'word',
    minPlayers: 2,
    maxPlayers: 10,
    difficulty: 'medium',
    avgMinutes: 6,
    accent: 'red',
    rules: [
      'Each round a random letter is drawn.',
      'Fill in an answer for every category starting with that letter, then lock in.',
      'Shout STOP! (lock a full sheet first) to give everyone else just 10 seconds.',
      'Unique answers score 10, shared answers score 5, blank or wrong-letter answers score 0.',
      'In review, challenge answers you think are fake. A majority strikes them. The host has the final word.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 10, 'Name Place Animal Thing needs 2–10 players');
    const s: NpatState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: players.map((p) => p.id),
      phase: 'answering',
      round: 0,
      rounds: [],
      usedLetters: [],
      stopCalledBy: null,
      deadline: null,
      totals: Object.fromEntries(players.map((p) => [p.id, 0])),
    };
    return startRound(s, dealer(ctx), ctx.now);
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.players.includes(playerId), 'You are not in this game');
    const s = structuredClone(state);
    const round = s.rounds[s.round]!;
    const cats = s.cfg.categories.length;
    switch (act.type) {
      case 'submit': {
        assertGame(s.phase === 'answering', 'Answers are closed for this round');
        assertGame(round.answers[playerId] === undefined, 'You already locked in your answers');
        const answers = Array.from({ length: cats }, (_, i) => (act.answers[i] ?? '').replace(/\s+/g, ' ').trim().slice(0, 40));
        round.answers[playerId] = answers;
        const full = answers.every((a) => autoValid(a, round.letter));
        if (s.cfg.stopEnabled && full && !s.stopCalledBy) {
          s.stopCalledBy = playerId;
          s.deadline = Math.min(s.deadline ?? Infinity, ctx.now + STOP_MS);
        }
        if (s.players.every((p) => round.answers[p] !== undefined)) return toReview(s, ctx.now);
        return s;
      }
      case 'challenge': {
        assertGame(s.phase === 'review', 'Challenges happen during review');
        assertGame(act.player !== playerId, 'You cannot challenge your own answer');
        assertGame(s.players.includes(act.player) && act.cat < cats, 'Unknown answer');
        assertGame(autoValid(round.answers[act.player]?.[act.cat], round.letter), 'That answer already scores zero');
        const list = round.challenges[act.player]![act.cat]!;
        const has = list.includes(playerId);
        if (act.on && !has) list.push(playerId);
        if (!act.on && has) list.splice(list.indexOf(playerId), 1);
        return s;
      }
      case 'referee': {
        assertGame(s.phase === 'review', 'The referee rules during review');
        assertGame(ctx.hostId === playerId, 'Only the host can referee');
        assertGame(s.players.includes(act.player) && act.cat < cats, 'Unknown answer');
        assertGame(!!round.answers[act.player]?.[act.cat], 'That box is blank');
        round.referee[act.player]![act.cat] = act.verdict === 'clear' ? null : act.verdict;
        return s;
      }
      case 'done-review': {
        assertGame(s.phase === 'review', 'Not in review');
        if (!round.reviewDone.includes(playerId)) round.reviewDone.push(playerId);
        if (s.players.every((p) => round.reviewDone.includes(p))) return toResults(s, ctx.now);
        return s;
      }
    }
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    const round = s.rounds[s.round]!;
    if (s.phase === 'answering') {
      // Pens down: anyone who hasn't locked in submits a blank sheet.
      for (const p of s.players) if (!round.answers[p]) round.answers[p] = Array(s.cfg.categories.length).fill('');
      return toReview(s, ctx.now);
    }
    if (s.phase === 'review') return toResults(s, ctx.now);
    if (s.phase === 'results') {
      if (s.round + 1 >= s.cfg.rounds) {
        s.phase = 'done';
        s.deadline = null;
        return s;
      }
      s.round += 1;
      return startRound(s, dealer(ctx), ctx.now);
    }
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || !state.players.includes(playerId)) return state;
    const s = structuredClone(state);
    s.players = s.players.filter((p) => p !== playerId);
    if (s.players.length < 2) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    const round = s.rounds[s.round]!;
    if (s.phase === 'answering' && s.players.every((p) => round.answers[p] !== undefined)) return toReview(s, ctx.now);
    if (s.phase === 'review' && s.players.every((p) => round.reviewDone.includes(p))) return toResults(s, ctx.now);
    return s;
  },

  view(s, viewer) {
    if (s.phase !== 'answering') return s;
    // While answering, nobody may see anybody else's sheet — only who has locked in.
    const rounds = s.rounds.map((r, i) =>
      i !== s.round
        ? r
        : {
            ...r,
            answers: viewer && r.answers[viewer] ? { [viewer]: r.answers[viewer] } : {},
            locked: Object.keys(r.answers),
          },
    );
    return { ...s, rounds };
  },

  activePlayers(s) {
    const r = s.rounds[s.round];
    if (!r) return [];
    if (s.phase === 'answering') return s.players.filter((p) => !r.answers[p]);
    if (s.phase === 'review') return s.players.filter((p) => !r.reviewDone.includes(p));
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const scores = s.totals;
    const ranked = s.players.slice().sort((a, b) => scores[b]! - scores[a]!);
    const top = ranked.length ? scores[ranked[0]!]! : 0;
    const winners = ranked.filter((p) => scores[p] === top);
    const stats: Record<string, Record<string, number>> = {};
    for (const p of Object.keys(s.names)) {
      const uniques = s.rounds.reduce((n, r) => n + (r.scores?.[p]?.filter((x) => x === 10).length ?? 0), 0);
      stats[p] = { points: scores[p] ?? 0, uniques };
    }
    if (winners.length !== 1) return { winners: [], draw: true, scores, summary: `Tie at ${top} points`, stats };
    return { winners, draw: false, scores, summary: `${s.names[winners[0]!]} wins with ${top} points`, stats };
  },
};

function startRound(s: NpatState, pick: <T>(a: readonly T[]) => T, now: number): NpatState {
  const pool = (s.cfg.includeHardLetters ? ALL_LETTERS : EASY_LETTERS).filter((l) => !s.usedLetters.includes(l));
  const letter = pick(pool.length ? pool : EASY_LETTERS);
  s.usedLetters.push(letter);
  const cats = s.cfg.categories.length;
  s.rounds[s.round] = {
    letter,
    answers: {},
    challenges: Object.fromEntries(s.players.map((p) => [p, Array.from({ length: cats }, () => [])])),
    referee: Object.fromEntries(s.players.map((p) => [p, Array(cats).fill(null)])),
    reviewDone: [],
    scores: null,
  };
  s.phase = 'answering';
  s.stopCalledBy = null;
  s.deadline = now + s.cfg.roundSeconds * 1000;
  return s;
}

function toReview(s: NpatState, now: number): NpatState {
  s.phase = 'review';
  s.deadline = now + s.cfg.reviewSeconds * 1000;
  return s;
}

function toResults(s: NpatState, now: number): NpatState {
  const round = s.rounds[s.round]!;
  round.scores = scoreRound(round, s.players, s.cfg.categories.length);
  for (const p of s.players) s.totals[p] = (s.totals[p] ?? 0) + round.scores[p]!.reduce((a, b) => a + b, 0);
  s.phase = 'results';
  s.deadline = now + RESULTS_MS;
  return s;
}
