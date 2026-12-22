import { z } from 'zod';
import { assertGame, normalizeText, type GameModule } from '../engine.js';
import { HANGMAN_CATEGORIES, type HangmanCategory } from '../data/packs.js';
import { parseWith } from './util.js';
import { later, nextActive, rankOutcome } from './turns.js';

/**
 * Hangman for groups.
 *  - "setter" mode: players take turns choosing a secret word for everyone else.
 *  - "server" mode: RECESS picks a word from the chosen category and everyone guesses.
 * Guessers take turns calling a letter or trying to solve. Wrong guesses (and wrong
 * solves) cost the group a life. The secret is never sent to guessers until the reveal.
 */

export const HANGMAN_LIVES = { easy: 8, medium: 6, hard: 5 } as const;
const CATEGORY_IDS = Object.keys(HANGMAN_CATEGORIES) as [HangmanCategory, ...HangmanCategory[]];

const config = z.object({
  mode: z.enum(['setter', 'server']).default('setter'),
  category: z.enum(['mixed', ...CATEGORY_IDS]).default('mixed'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  /** Rounds in server mode (setter mode: everyone sets once). */
  rounds: z.number().int().min(1).max(10).default(3),
  turnSeconds: z.number().int().min(0).max(60).default(20),
});
export type HangmanConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set'), word: z.string().min(1).max(30), hint: z.string().max(30).optional() }),
  z.object({ type: z.literal('random') }),
  z.object({ type: z.literal('letter'), letter: z.string().regex(/^[a-zA-Z]$/) }),
  z.object({ type: z.literal('solve'), word: z.string().min(1).max(40) }),
]);
export type HangmanAction = z.infer<typeof action>;

export interface HangmanEvent { player: string; kind: 'hit' | 'miss' | 'solved' | 'wrong-solve' | 'timeout'; text?: string }

export interface HangmanState {
  cfg: HangmanConfig;
  names: Record<string, string>;
  players: string[];
  phase: 'setting' | 'guessing' | 'reveal' | 'done';
  round: number;
  totalRounds: number;
  setter: string | null;
  turn: number; // index into players (skips the setter)
  secret: string;
  hint: string;
  guessed: string[];
  wrong: number;
  lives: number;
  scores: Record<string, number>;
  events: HangmanEvent[];
  result: 'solved' | 'hanged' | null;
  left: string[];
  deadline: number | null;
}

const SETTING_SECONDS = 40;
const REVEAL_MS = 4500;

export const hangman: GameModule<HangmanState, HangmanAction, HangmanConfig> = {
  meta: {
    id: 'hangman',
    name: 'Hangman',
    tagline: 'Guess the word before the drawing is finished.',
    category: 'word',
    minPlayers: 2,
    maxPlayers: 8,
    difficulty: 'easy',
    avgMinutes: 6,
    accent: 'orange',
    rules: [
      'One player picks a secret word (or RECESS picks one), and everyone else guesses.',
      'Guessers take turns calling a letter or trying to solve the whole word.',
      'Each wrong letter or wrong solve adds a line to the drawing. Run out of lives and the word wins.',
      'Guessers score for every letter they find and big for solving; the setter scores when the group gets it wrong.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 8, 'Hangman needs 2–8 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    const s: HangmanState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: order,
      phase: 'setting',
      round: 0,
      totalRounds: cfg.mode === 'setter' ? order.length : cfg.rounds,
      setter: null,
      turn: 0,
      secret: '',
      hint: '',
      guessed: [],
      wrong: 0,
      lives: HANGMAN_LIVES[cfg.difficulty],
      scores: Object.fromEntries(order.map((p) => [p, 0])),
      events: [],
      result: null,
      left: [],
      deadline: null,
    };
    return startRound(s, ctx.rng.pick.bind(ctx.rng), ctx.now);
  },

  apply(state, playerId, act, ctx) {
    const s = structuredClone(state);
    switch (act.type) {
      case 'set':
      case 'random': {
        assertGame(s.phase === 'setting' && s.setter === playerId, 'You’re not choosing the word this round');
        if (act.type === 'random') return chooseRandom(s, ctx.rng.pick.bind(ctx.rng), ctx.now);
        const word = act.word.toLowerCase().replace(/\s+/g, ' ').trim();
        assertGame(/^[a-z ]+$/.test(word), 'Use letters and spaces only');
        assertGame(word.replace(/ /g, '').length >= 3, 'Pick something with at least 3 letters');
        assertGame(word.split(' ').length <= 3, 'Keep it to three words or fewer');
        s.secret = word;
        s.hint = (act.hint ?? '').trim().slice(0, 30) || 'Chosen by a player';
        return beginGuessing(s, ctx.now);
      }
      case 'letter': {
        assertGame(s.phase === 'guessing', 'Wait for the word to be chosen');
        assertGame(s.players[s.turn] === playerId, "It's not your turn to guess");
        const l = act.letter.toLowerCase();
        assertGame(!s.guessed.includes(l), `“${l.toUpperCase()}” has already been guessed`);
        s.guessed.push(l);
        const hits = [...s.secret].filter((c) => c === l).length;
        if (hits) {
          s.scores[playerId] = (s.scores[playerId] ?? 0) + hits;
          s.events.push({ player: playerId, kind: 'hit', text: l });
          if (revealedAll(s)) {
            s.scores[playerId]! += 3;
            return endRound(s, 'solved', ctx.now);
          }
        } else {
          s.wrong += 1;
          s.events.push({ player: playerId, kind: 'miss', text: l });
          if (s.setter) s.scores[s.setter] = (s.scores[s.setter] ?? 0) + 1;
          if (s.wrong >= s.lives) return endRound(s, 'hanged', ctx.now);
        }
        return passTurn(s, ctx.now);
      }
      case 'solve': {
        assertGame(s.phase === 'guessing', 'Wait for the word to be chosen');
        assertGame(s.players[s.turn] === playerId, "It's not your turn to guess");
        if (normalizeText(act.word) === normalizeText(s.secret)) {
          const hidden = new Set([...s.secret].filter((c) => c !== ' ' && !s.guessed.includes(c))).size;
          s.scores[playerId] = (s.scores[playerId] ?? 0) + 3 + hidden * 2;
          s.events.push({ player: playerId, kind: 'solved', text: s.secret });
          return endRound(s, 'solved', ctx.now);
        }
        s.wrong += 1;
        s.events.push({ player: playerId, kind: 'wrong-solve', text: act.word.slice(0, 40) });
        if (s.setter) s.scores[s.setter] = (s.scores[s.setter] ?? 0) + 1;
        if (s.wrong >= s.lives) return endRound(s, 'hanged', ctx.now);
        return passTurn(s, ctx.now);
      }
    }
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'setting') return chooseRandom(s, ctx.rng.pick.bind(ctx.rng), ctx.now);
    if (s.phase === 'guessing') {
      // Too slow costs the group a life (keeps idle games moving to an end).
      s.events.push({ player: s.players[s.turn]!, kind: 'timeout' });
      s.wrong += 1;
      if (s.setter) s.scores[s.setter] = (s.scores[s.setter] ?? 0) + 1;
      if (s.wrong >= s.lives) return endRound(s, 'hanged', ctx.now);
      return passTurn(s, ctx.now);
    }
    if (s.phase === 'reveal') {
      s.round += 1;
      if (s.round >= s.totalRounds) {
        s.phase = 'done';
        s.deadline = null;
        return s;
      }
      return startRound(s, ctx.rng.pick.bind(ctx.rng), ctx.now);
    }
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.players.filter((p) => !s.left.includes(p)).length < 2) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    if (s.setter === playerId && (s.phase === 'setting' || s.phase === 'guessing')) return endRound(s, 'solved', ctx.now);
    if (s.phase === 'guessing' && s.players[s.turn] === playerId) return passTurn(s, ctx.now);
    return s;
  },

  view(s, viewer) {
    const reveal = s.phase === 'reveal' || s.phase === 'done' || (viewer !== null && viewer === s.setter);
    const masked = [...s.secret].map((c) => (c === ' ' ? ' ' : reveal || s.guessed.includes(c) ? c : '_')).join('');
    return { ...s, secret: reveal ? s.secret : null, masked };
  },

  activePlayers(s) {
    if (s.phase === 'setting') return s.setter ? [s.setter] : [];
    if (s.phase === 'guessing') return [s.players[s.turn]!];
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const eligible = s.players.filter((p) => !s.left.includes(p));
    const r = rankOutcome(s.scores, eligible);
    return { winners: r.winners, draw: r.draw, scores: s.scores, summary: r.draw ? `Tie at ${r.top} points` : `${s.names[r.winners[0]!]} wins with ${r.top} points` };
  },
};

const revealedAll = (s: HangmanState) => [...s.secret].every((c) => c === ' ' || s.guessed.includes(c));
const isGuesser = (s: HangmanState, p: string) => p !== s.setter && !s.left.includes(p);

function startRound(s: HangmanState, pick: <T>(a: readonly T[]) => T, now: number): HangmanState {
  s.guessed = [];
  s.wrong = 0;
  s.events = [];
  s.result = null;
  s.secret = '';
  s.hint = '';
  if (s.cfg.mode === 'setter') {
    // Each player sets once, in order; skip anyone who left.
    let setter: string | undefined;
    while (s.round < s.totalRounds && s.left.includes((setter = s.players[s.round % s.players.length]!))) s.round++;
    if (s.round >= s.totalRounds) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    s.setter = setter!;
    s.phase = 'setting';
    s.deadline = now + SETTING_SECONDS * 1000;
    return s;
  }
  s.setter = null;
  return chooseRandom(s, pick, now);
}

function chooseRandom(s: HangmanState, pick: <T>(a: readonly T[]) => T, now: number): HangmanState {
  const cat = s.cfg.category === 'mixed' ? pick(CATEGORY_IDS) : s.cfg.category;
  s.secret = pick(HANGMAN_CATEGORIES[cat].words as readonly string[]);
  s.hint = HANGMAN_CATEGORIES[cat].label;
  return beginGuessing(s, now);
}

function beginGuessing(s: HangmanState, now: number): HangmanState {
  s.phase = 'guessing';
  // First guesser: the player after the setter (or a rotating start in server mode).
  const start = s.setter ? s.players.indexOf(s.setter) : (s.round - 1 + s.players.length) % s.players.length;
  s.turn = nextActive(s.players, start, (p) => !isGuesser(s, p));
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function passTurn(s: HangmanState, now: number): HangmanState {
  s.turn = nextActive(s.players, s.turn, (p) => !isGuesser(s, p));
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function endRound(s: HangmanState, result: 'solved' | 'hanged', now: number): HangmanState {
  s.result = result;
  if (result === 'hanged' && s.setter) s.scores[s.setter] = (s.scores[s.setter] ?? 0) + 5;
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}
