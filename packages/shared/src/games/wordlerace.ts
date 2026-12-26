import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { deal } from '../deal.js';
import { WORDLE_ANSWERS } from '../data/typing.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Wordle Race: everyone hunts the same secret five-letter word at the same time, six
 * guesses each. You see your own letters; for opponents you only see their colour
 * pattern, so you can tell who's close without being given their letters.
 */

export type Mark = 'g' | 'y' | 'x';
const MAX_GUESSES = 6;
const REVEAL_MS = 6000;

const config = z.object({
  rounds: z.number().int().min(1).max(7).default(3),
  roundSeconds: z.number().int().min(60).max(300).default(150),
});
export type WordleConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('guess'), word: z.string().trim().length(5).regex(/^[a-zA-Z]+$/, 'Letters only') });
export type WordleAction = z.infer<typeof action>;

export interface WordleGuess { word: string; marks: Mark[] }
export interface WordleBoard { guesses: WordleGuess[]; solvedAt: number | null; points: number }

export interface WordleState {
  cfg: WordleConfig;
  names: Record<string, string>;
  players: string[];
  round: number;
  secrets: string[];
  phase: 'play' | 'reveal' | 'done';
  roundStart: number;
  boards: Record<string, WordleBoard>;
  firstSolver: string | null;
  scores: Record<string, number>;
  /** Fewest guesses each player needed to solve a word (0 = never solved). */
  best: Record<string, number>;
  left: string[];
  deadline: number | null;
}

/** Standard Wordle colouring, handling repeated letters correctly. */
export function markGuess(guess: string, secret: string): Mark[] {
  const marks: Mark[] = Array(5).fill('x');
  const pool: Record<string, number> = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === secret[i]) marks[i] = 'g';
    else pool[secret[i]!] = (pool[secret[i]!] ?? 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (marks[i] === 'g') continue;
    const c = guess[i]!;
    if ((pool[c] ?? 0) > 0) {
      marks[i] = 'y';
      pool[c]! -= 1;
    }
  }
  return marks;
}

const ANSWER_SET = new Set(WORDLE_ANSWERS);
const freshBoards = (players: string[]) => Object.fromEntries(players.map((p) => [p, { guesses: [], solvedAt: null, points: 0 }]));

export const wordleRace: GameModule<WordleState, WordleAction, WordleConfig> = {
  meta: {
    id: 'wordle-race',
    name: 'Wordle Race',
    tagline: 'Same secret word. Six guesses. Who cracks it first?',
    category: 'word',
    minPlayers: 1,
    maxPlayers: 10,
    difficulty: 'medium',
    avgMinutes: 6,
    accent: 'green',
    rules: [
      'Everyone tries to guess the same secret five-letter word, with six guesses each.',
      'Green means right letter, right spot. Yellow means the letter is in the word somewhere else. Grey means it isn’t in the word.',
      'You can see how close your opponents are by their colours, but not their letters.',
      'Solve it in fewer guesses and faster for more points. The first solver gets a bonus.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 1 && players.length <= 10, 'Wordle Race is for 1–10 players');
    const ids = players.map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: ids,
      round: 0,
      secrets: deal(ctx, WORDLE_ANSWERS, cfg.rounds),
      phase: 'play',
      roundStart: ctx.now,
      boards: freshBoards(ids),
      firstSolver: null,
      scores: Object.fromEntries(ids.map((p) => [p, 0])),
      best: Object.fromEntries(ids.map((p) => [p, 0])),
      left: [],
      deadline: ctx.now + cfg.roundSeconds * 1000,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase === 'play', 'Wait for the next word');
    const b = state.boards[playerId];
    assertGame(b && !state.left.includes(playerId), 'You’re not in this game');
    assertGame(b.solvedAt === null, 'You already solved it!');
    assertGame(b.guesses.length < MAX_GUESSES, 'No guesses left this round');
    const word = act.word.toLowerCase();
    const known = ANSWER_SET.has(word) || (ctx.services?.isWord?.(word) ?? false);
    assertGame(known, `“${word.toUpperCase()}” isn’t in our word list`);
    const s = structuredClone(state);
    const secret = s.secrets[s.round]!;
    const me = s.boards[playerId]!;
    me.guesses.push({ word, marks: markGuess(word, secret) });
    if (word === secret) {
      me.solvedAt = ctx.now;
      const total = s.cfg.roundSeconds * 1000;
      const timeLeft = Math.max(0, (s.deadline ?? ctx.now) - ctx.now);
      me.points = 100 + (MAX_GUESSES - me.guesses.length) * 20 + Math.round((timeLeft / total) * 50);
      if (!s.firstSolver) {
        s.firstSolver = playerId;
        me.points += 25;
      }
      s.scores[playerId] = (s.scores[playerId] ?? 0) + me.points;
      const prev = s.best[playerId] ?? 0;
      s.best[playerId] = prev === 0 ? me.guesses.length : Math.min(prev, me.guesses.length);
    }
    return roundOver(s) ? reveal(s, ctx.now) : s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'play') return reveal(s, ctx.now);
    s.round += 1;
    if (s.round >= s.secrets.length) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    s.phase = 'play';
    s.boards = freshBoards(s.players);
    s.firstSolver = null;
    s.roundStart = ctx.now;
    s.deadline = ctx.now + s.cfg.roundSeconds * 1000;
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.left.length >= s.players.length) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    return s.phase === 'play' && roundOver(s) ? reveal(s, ctx.now) : s;
  },

  view(s, viewer) {
    if (s.phase !== 'play') return { ...s, secret: s.secrets[s.round] ?? null, secrets: undefined };
    // Opponents' letters are hidden while the round is live; their colours are not.
    const boards = Object.fromEntries(
      Object.entries(s.boards).map(([p, b]) => [p, p === viewer ? b : { ...b, guesses: b.guesses.map((g) => ({ word: '', marks: g.marks })) }]),
    );
    return { ...s, boards, secret: null, secrets: undefined };
  },

  activePlayers: (s) => (s.phase === 'play' ? s.players.filter((p) => !s.left.includes(p) && s.boards[p]!.solvedAt === null && s.boards[p]!.guesses.length < MAX_GUESSES) : []),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const eligible = s.players.filter((p) => !s.left.includes(p));
    const stats = Object.fromEntries(s.players.map((p) => [p, { bestGuesses: s.best[p] ?? 0 }]));
    if (s.players.length === 1) {
      return { winners: [], draw: false, solo: true, scores: s.scores, stats, summary: `${s.scores[s.players[0]!] ?? 0} points over ${s.secrets.length} word${s.secrets.length > 1 ? 's' : ''}` };
    }
    const r = rankOutcome(s.scores, eligible);
    if (r.draw) return { winners: [], draw: true, scores: s.scores, stats, summary: `Tied on ${r.top} points` };
    return { winners: r.winners, draw: false, scores: s.scores, stats, summary: `${s.names[r.winners[0]!]} cracked the most, ${r.top} points` };
  },
};

function roundOver(s: WordleState) {
  return s.players.filter((p) => !s.left.includes(p)).every((p) => s.boards[p]!.solvedAt !== null || s.boards[p]!.guesses.length >= MAX_GUESSES);
}

function reveal(s: WordleState, now: number): WordleState {
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}
