import { normalizeText } from '../engine.js';
import { HANGMAN_CATEGORIES } from '../data/packs.js';
import { TEST_WORDS, WORDLE_ANSWERS } from '../data/typing.js';
import { EVERYDAY_NOUNS, knownAnswers } from '../data/bots.js';
import type { HangmanState } from '../games/hangman.js';
import type { NpatRound, NpatState } from '../games/npat.js';
import type { SequenceState } from '../games/sequencememory.js';
import type { TypeRacerState } from '../games/typeracer.js';
import type { TypingTestState } from '../games/typingtest.js';
import { WORD_CHAIN_DIFFICULTY, type WordChainState } from '../games/wordchain.js';
import { markGuess, type WordleState } from '../games/wordlerace.js';
import { chance, noise, think, type BotBrain } from './types.js';

const COMMON = [...new Set([...EVERYDAY_NOUNS, ...TEST_WORDS, ...WORDLE_ANSWERS, ...Object.values(HANGMAN_CATEGORIES).flatMap((c) => c.words as readonly string[])])].filter((w) => /^[a-z]{3,}$/.test(w));
const FREQ = 'etaoinshrdlucmfwypvbgkjqxz';

/** Does this look like keyboard mashing rather than an answer? Kind to unusual names. */
export function looksFake(s: string): boolean {
  const w = normalizeText(s).replace(/ /g, '');
  return w.length < 2 || !/[aeiouy]/.test(w) || /(.)\1\1/.test(w) || /[^aeiouy]{6}/.test(w) || (w.length >= 4 && new Set(w).size <= 2);
}

export const wordChainBot: BotBrain = {
  key: (v: WordChainState, id) => (!v.finished && v.order[v.turn] === id ? `w${v.words.length}:${v.events.length}` : null),
  plan({ view, skill, rng, words, now }) {
    const s = view as WordChainState;
    const left = (s.deadline ?? now + 9000) - now;
    const min = WORD_CHAIN_DIFFICULTY[s.cfg.difficulty].minLength;
    const p = s.letter.toLowerCase();
    const used = new Set(s.words.map((w) => w.word));
    const pool = COMMON.filter((w) => w[0] === p && w.length >= min && !used.has(w) && (words?.isWord(w) ?? true));
    // Everyone blanks sometimes; more often as the clock shrinks and the easy words run out.
    const blank = (1 - skill) * 0.2 + s.words.length * 0.004 * (1.3 - skill) + (pool.length < 4 ? 0.25 * (1 - skill) : 0);
    if (chance(rng, blank)) return { action: null, delay: left + 5000 };
    const word = pool.length ? rng.pick(pool) : words?.find(p, min, 5 + Math.round(skill * 5), used);
    if (!word) return { action: null, delay: left + 5000 };
    return { action: { type: 'word', word }, delay: Math.min(left * 0.85, think(rng, 2200 + (1 - skill) * 4500)) };
  },
};

export const wordleBot: BotBrain = {
  key(v: WordleState, id) {
    const b = v.boards[id];
    return v.phase === 'play' && b && b.solvedAt === null && b.guesses.length < 6 ? `r${v.round}:${b.guesses.length}` : null;
  },
  plan({ view, id, skill, rng }) {
    const mine = (view as WordleState).boards[id]!.guesses;
    const careful = chance(rng, 0.25 + skill * 0.75);
    const fits = WORDLE_ANSWERS.filter((w) => {
      if (mine.some((g) => g.word === w)) return false;
      // Careful play uses every clue; otherwise only the greens stick.
      return mine.every((g) => (careful ? markGuess(g.word, w).join() === g.marks.join() : g.marks.every((m, i) => m !== 'g' || w[i] === g.word[i])));
    });
    const word = rng.pick(fits.length ? fits : WORDLE_ANSWERS);
    return { action: { type: 'guess', word }, delay: think(rng, (mine.length ? 13000 : 6000) + (1 - skill) * 9000) };
  },
};

interface HangmanView extends Omit<HangmanState, 'secret'> { masked: string; secret: string | null }
export const hangmanBot: BotBrain = {
  key(v: HangmanView, id) {
    if (v.phase === 'setting') return v.setter === id ? `set${v.round}` : null;
    return v.phase === 'guessing' && v.players[v.turn] === id ? `g${v.round}:${v.guessed.length}:${v.wrong}:${v.events.length}` : null;
  },
  plan({ view, skill, rng }) {
    const s = view as HangmanView;
    if (s.phase === 'setting') return { action: { type: 'random' }, delay: think(rng, 2500) };
    const cat = Object.values(HANGMAN_CATEGORIES).find((c) => c.label === s.hint);
    const re = new RegExp(`^${[...s.masked].map((ch) => (ch === '_' ? `[^${s.guessed.join('') || '0'} ]` : ch)).join('')}$`);
    const failed = s.events.filter((e) => e.kind === 'wrong-solve').map((e) => e.text);
    const fits = ((cat ? cat.words : COMMON) as readonly string[]).filter((w) => re.test(w) && !failed.includes(w));
    const hidden = [...s.masked].filter((c) => c === '_').length;
    if (cat && fits.length === 1 && hidden > 1 && chance(rng, skill * 0.7)) return { action: { type: 'solve', word: fits[0]! }, delay: think(rng, 2600) };
    const open = [...FREQ].filter((l) => !s.guessed.includes(l));
    let letter = open[Math.min(open.length - 1, Math.floor(rng.next() ** 2 * (1 + (1 - skill) * 9)))]!;
    if (fits.length && chance(rng, 0.2 + skill * 0.7)) {
      const n = (l: string) => fits.filter((w) => w.includes(l)).length;
      letter = open.slice().sort((a, b) => n(b) - n(a))[0]!;
    }
    return { action: { type: 'letter', letter }, delay: think(rng, 2300) };
  },
};

export const npatBot: BotBrain = {
  key(v: NpatState, id) {
    const r = v.rounds[v.round] as (NpatRound & { locked?: string[] }) | undefined;
    if (!r) return null;
    if (v.phase === 'answering') return r.answers[id] ? null : `a${v.round}:${v.stopCalledBy ? 's' : ''}`;
    if (v.phase === 'review') return r.reviewDone.includes(id) ? null : `v${v.round}:${Object.values(r.challenges).flat().filter((c) => c.includes(id)).length}`;
    return null;
  },
  plan({ view, id, skill, rng, now }) {
    const s = view as NpatState;
    const r = s.rounds[s.round]!;
    if (s.phase === 'answering') {
      const rushed = !!s.stopCalledBy;
      const left = (s.deadline ?? now + 20000) - now;
      const answers = s.cfg.categories.map((c) => {
        const known = knownAnswers(c, r.letter);
        return known.length && chance(rng, (rushed ? 0.5 : 0.62) + skill * 0.36) ? rng.pick(known) : '';
      });
      const wait = rushed ? 2500 + rng.next() * 4500 : s.cfg.roundSeconds * 1000 * (0.42 + (1 - skill) * 0.35 + rng.next() * 0.15);
      return { action: { type: 'submit', answers }, delay: Math.min(left - 1200, wait) };
    }
    // Only challenge things that are plainly not words; the host can always overrule.
    for (const p of s.players) {
      if (p === id) continue;
      const sheet = r.answers[p] ?? [];
      for (let cat = 0; cat < sheet.length; cat++) {
        const a = sheet[cat]!;
        const repeated = sheet.some((x, i) => i < cat && x && normalizeText(x) === normalizeText(a));
        if (a && normalizeText(a)[0] === r.letter.toLowerCase() && normalizeText(a).length >= 2 && (looksFake(a) || repeated) && !r.challenges[p]![cat]!.includes(id))
          return { action: { type: 'challenge', player: p, cat, on: true }, delay: think(rng, 2200) };
      }
    }
    return { action: { type: 'done-review' }, delay: think(rng, 4500) };
  },
};

/** Typing speeds spread across real people: about 24 to 88 WPM. */
const wpmFor = (skill: number) => 24 + skill * 64;

export const typeRacerBot: BotBrain = {
  key: (v: TypeRacerState, id) => (v.phase !== 'done' && v.racers[id] && v.racers[id]!.finishedAt === null ? `w${v.racers[id]!.progress}` : null),
  plan({ view, id, skill, rng, now }) {
    const s = view as TypeRacerState;
    const i = s.racers[id]!.progress;
    const word = s.words[i]!;
    const wait = Math.max(0, s.startAt - now) + (i === 0 ? 350 : 0);
    const slip = chance(rng, 0.06) ? 700 : 0;
    return { action: { type: 'word', index: i, word }, delay: wait + ((word.length + 1) / 5 / wpmFor(skill)) * 60000 * (1 + noise(rng) * 0.25) + slip };
  },
};

export const typingTestBot: BotBrain = {
  key: (v: TypingTestState, id) => (v.phase !== 'done' && v.typists[id] ? `w${v.typists[id]!.index}` : null),
  plan({ view, id, skill, rng, now }) {
    const s = view as TypingTestState;
    const i = s.typists[id]!.index;
    const word = s.words[i];
    if (!word) return null;
    const text = chance(rng, 0.02 + (1 - skill) * 0.05) ? word.slice(0, -1) : word;
    return { action: { type: 'word', text }, delay: Math.max(0, s.startAt - now) + (i === 0 ? 350 : 0) + ((word.length + 1) / 5 / wpmFor(skill)) * 60000 * (1 + noise(rng) * 0.25) };
  },
};

export const sequenceBot: BotBrain = {
  key: (v: SequenceState, id) => (v.phase === 'input' && v.seq[id] && !v.seq[id]!.out && v.seq[id]!.status === 'playing' ? `l${v.level}:${v.seq[id]!.progress}` : null),
  observe({ view, mem }) {
    const s = view as SequenceState;
    // Shown to everyone while the tiles light up; the bot has to hold on to it like you do.
    if (s.phase === 'show' && s.sequence.length) mem.seq = s.sequence.slice();
  },
  plan({ view, id, skill, rng, mem }) {
    const s = view as SequenceState;
    const seq = (mem.seq ?? []) as number[];
    const i = s.seq[id]!.progress;
    const span = 4.5 + skill * 9;
    const slip = Math.max(0.002, (seq.length - span) * 0.03);
    const right = seq[i] ?? 0;
    const tiles = s.cfg.grid * s.cfg.grid;
    const tile = chance(rng, slip) ? (right + rng.int(1, tiles - 1)) % tiles : right;
    return { action: { type: 'tap', tile }, delay: think(rng, i === 0 ? 900 : 430) };
  },
};
