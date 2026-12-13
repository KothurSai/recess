import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';

/**
 * Word Chain: each word must start with the last letter of the previous word.
 * Running out of time costs a life; the last player standing wins.
 * The turn timer shrinks by one second each full rotation (to a floor) to keep pressure on.
 * Dictionary validation is injected through ctx.services.isWord (server-side word list).
 */

export const WORD_CHAIN_DIFFICULTY = {
  easy: { minLength: 3, seconds: 25, floor: 10 },
  medium: { minLength: 4, seconds: 18, floor: 8 },
  hard: { minLength: 5, seconds: 12, floor: 6 },
} as const;

const config = z.object({
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  lives: z.number().int().min(1).max(3).default(2),
});
export type WordChainConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('word'), word: z.string().min(1).max(40) });
export type WordChainAction = z.infer<typeof action>;

export interface WordChainState {
  cfg: WordChainConfig;
  names: Record<string, string>;
  order: string[];
  lives: Record<string, number>;
  points: Record<string, number>;
  turn: number;
  letter: string;
  words: { player: string; word: string }[];
  events: { kind: 'timeout' | 'out'; player: string }[];
  rotation: number;
  turnSeconds: number;
  deadline: number | null;
  winner: string | null;
  finished: boolean;
}

const START_LETTERS = 'ABCDEFGHILMNOPRSTW'.split('');

export const wordChain: GameModule<WordChainState, WordChainAction, WordChainConfig> = {
  meta: {
    id: 'word-chain',
    name: 'Word Chain',
    tagline: 'Apple → Elephant → Tiger → … think fast before the bell rings.',
    category: 'word',
    minPlayers: 2,
    maxPlayers: 8,
    difficulty: 'medium',
    avgMinutes: 5,
    accent: 'yellow',
    rules: [
      'Say a real English word starting with the last letter of the previous word.',
      'No repeats — every word can be used once per game.',
      'Longer words score more points.',
      'Run out of time and you lose a life. Lose them all and you are out.',
      'The clock gets shorter every rotation. Last player standing wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 8, 'Word Chain needs 2–8 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    const d = WORD_CHAIN_DIFFICULTY[cfg.difficulty];
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order,
      lives: Object.fromEntries(order.map((p) => [p, cfg.lives])),
      points: Object.fromEntries(order.map((p) => [p, 0])),
      turn: 0,
      letter: ctx.rng.pick(START_LETTERS),
      words: [],
      events: [],
      rotation: 0,
      turnSeconds: d.seconds,
      deadline: ctx.now + d.seconds * 1000,
      winner: null,
      finished: false,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(!state.finished, 'The game is over');
    assertGame(state.order[state.turn] === playerId, "It's not your turn");
    const word = act.word.trim().toLowerCase();
    const d = WORD_CHAIN_DIFFICULTY[state.cfg.difficulty];
    assertGame(/^[a-z]+$/.test(word), 'Letters only — no spaces, numbers or symbols');
    assertGame(word[0] === state.letter.toLowerCase(), `Your word must start with “${state.letter}”`);
    assertGame(word.length >= d.minLength, `Words need at least ${d.minLength} letters on ${state.cfg.difficulty}`);
    assertGame(!state.words.some((w) => w.word === word), `“${word}” has already been played`);
    const isWord = ctx.services?.isWord;
    assertGame(isWord, 'Dictionary unavailable — try again shortly');
    assertGame(isWord(word), `“${word}” isn’t in our dictionary`);

    const s = structuredClone(state);
    s.words.push({ player: playerId, word });
    s.points[playerId]! += word.length;
    s.letter = word[word.length - 1]!.toUpperCase();
    return passTurn(s, ctx.now);
  },

  deadline: (s) => (s.finished ? null : s.deadline),

  tick(state, ctx) {
    if (state.finished || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    const p = s.order[s.turn]!;
    s.lives[p]! -= 1;
    s.events.push({ kind: s.lives[p]! <= 0 ? 'out' : 'timeout', player: p });
    return passTurn(s, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.finished || (state.lives[playerId] ?? 0) <= 0) return state;
    const s = structuredClone(state);
    const wasTurn = s.order[s.turn] === playerId;
    s.lives[playerId] = 0;
    s.events.push({ kind: 'out', player: playerId });
    if (alive(s).length <= 1) return finish(s);
    return wasTurn ? passTurn(s, ctx.now) : s;
  },

  view: (s) => ({ ...s, minLength: WORD_CHAIN_DIFFICULTY[s.cfg.difficulty].minLength }),
  activePlayers: (s) => (s.finished ? [] : [s.order[s.turn]!]),

  outcome(s) {
    if (!s.finished) return null;
    return {
      winners: s.winner ? [s.winner] : [],
      draw: !s.winner,
      scores: s.points,
      summary: s.winner ? `${s.names[s.winner]} is the last one standing` : 'Nobody survived!',
      stats: Object.fromEntries(s.order.map((p) => [p, { words: s.words.filter((w) => w.player === p).length, longest: Math.max(0, ...s.words.filter((w) => w.player === p).map((w) => w.word.length)) }])),
    };
  },
};

const alive = (s: WordChainState) => s.order.filter((p) => (s.lives[p] ?? 0) > 0);

function finish(s: WordChainState): WordChainState {
  const left = alive(s);
  s.finished = true;
  s.deadline = null;
  s.winner = left.length === 1 ? left[0]! : null;
  return s;
}

function passTurn(s: WordChainState, now: number): WordChainState {
  if (alive(s).length <= 1) return finish(s);
  const n = s.order.length;
  let i = s.turn;
  for (let k = 0; k < n; k++) {
    i = (i + 1) % n;
    if (i === 0) {
      s.rotation += 1;
      const d = WORD_CHAIN_DIFFICULTY[s.cfg.difficulty];
      s.turnSeconds = Math.max(d.floor, d.seconds - s.rotation);
    }
    if ((s.lives[s.order[i]!] ?? 0) > 0) break;
  }
  s.turn = i;
  s.deadline = now + s.turnSeconds * 1000;
  return s;
}
