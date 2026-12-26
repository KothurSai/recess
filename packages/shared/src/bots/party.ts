import { normalizeText } from '../engine.js';
import { CHARADES_PACKS, CHARADES_TOKENS } from '../data/charades.js';
import { DRAWING_WORDS, TWENTY_Q_SECRETS, WHISPER_STARTERS } from '../data/packs.js';
import { BOT_TRUTHS, charadesClues, factAnswer, FACTS, SONG_TITLES } from '../data/bots.js';
import { sketchActions, SKETCHES } from '../data/sketches.js';
import type { AntakshariState } from '../games/antakshari.js';
import { promptShape, type CharadesState } from '../games/charades.js';
import type { DrawingState } from '../games/drawing.js';
import type { HandCricketState } from '../games/handcricket.js';
import type { Hand, RpsThrow } from '../games/rps.js';
import type { TruthOrDareState } from '../games/truthordare.js';
import type { TwentyQState } from '../games/twentyquestions.js';
import type { WhispersState } from '../games/whispers.js';
import type { WyrState } from '../games/wouldyourather.js';
import { chance, think, type BotBrain } from './types.js';
import { looksFake } from './words.js';

// ── Rock Paper Scissors: looks for habits, like people do ────────────────────
const HANDS: Hand[] = ['rock', 'paper', 'scissors'];
const COUNTER: Record<Hand, Hand> = { rock: 'paper', paper: 'scissors', scissors: 'rock' };
interface RpsView { champion: string | null; rounds: { id: string; a: string; b: string | null; winner: string | null; throws: RpsThrow[]; thrown: string[] }[][] }
const rpsMatch = (v: RpsView, id: string) => v.rounds.at(-1)?.find((m) => !m.winner && m.b && (m.a === id || m.b === id));

/** Guess what comes next from what followed the same number before. */
function predict<T extends string | number>(history: T[], options: readonly T[]): T | null {
  if (history.length < 2) return null;
  const last = history.at(-1)!;
  const count = new Map<T, number>(options.map((o) => [o, 0.3]));
  history.forEach((h, i) => {
    count.set(h, (count.get(h) ?? 0) + 0.5);
    if (i && history[i - 1] === last) count.set(h, (count.get(h) ?? 0) + 1.6);
  });
  return [...count].sort((a, b) => b[1] - a[1])[0]![0];
}

export const rpsBot: BotBrain = {
  key(v: RpsView, id) {
    const m = v.champion ? undefined : rpsMatch(v, id);
    return m && !m.thrown.includes(id) ? `${m.id}:${m.throws.length}` : null;
  },
  plan({ view, id, skill, rng }) {
    const m = rpsMatch(view as RpsView, id)!;
    const theirs = m.throws.map((t) => (m.a === id ? t.b : t.a));
    const guess = predict(theirs, HANDS);
    return { action: { type: 'throw', hand: guess && chance(rng, skill * 0.7) ? COUNTER[guess] : rng.pick(HANDS) }, delay: (m.throws.length ? 1500 : 600) + think(rng, 900) };
  },
};

// ── Hand Cricket ─────────────────────────────────────────────────────────────
interface CricketView extends HandCricketState { batter: string | null; bowler: string | null; ownPick: number | null }
export const handCricketBot: BotBrain = {
  key(v: CricketView, id) {
    const captain = v.teams[0][0] === id || v.teams[1][0] === id;
    if (v.phase === 'toss-call') return v.toss.caller === id ? 'call' : null;
    if (v.phase === 'toss-throw') return captain && v.toss.throws[id] === undefined ? 'toss' : null;
    if (v.phase === 'toss-choice') return v.toss.winner === id ? 'choose' : null;
    if (v.phase !== 'play' || v.ownPick !== null || (v.batter !== id && v.bowler !== id)) return null;
    return `b${v.innings.length}:${v.innings.at(-1)!.balls}`;
  },
  plan({ view, id, skill, rng }) {
    const v = view as CricketView;
    if (v.phase === 'toss-call') return { action: { type: 'call', call: rng.pick(['odd', 'even']) }, delay: think(rng, 1300) };
    if (v.phase === 'toss-throw') return { action: { type: 'throw', n: rng.int(0, 6) }, delay: think(rng, 1300) };
    if (v.phase === 'toss-choice') return { action: { type: 'choose', choice: rng.pick(['bat', 'bowl']) }, delay: think(rng, 1500) };
    const batting = v.batter === id;
    const nums = [0, 1, 2, 3, 4, 5, 6];
    const seen = v.innings.flatMap((i) => i.log).flatMap((b) => (batting ? (b.bowler !== id && b.batter === id ? [b.bowl] : []) : b.batter !== id ? [b.bat] : []));
    const guess = predict(seen, nums);
    let n: number;
    if (batting) {
      const safe = guess !== null && chance(rng, skill * 0.8) ? nums.filter((x) => x !== guess) : nums;
      // Batters like big numbers.
      n = rng.pick(safe.flatMap((x) => Array(1 + (x >= 4 ? 2 : x >= 2 ? 1 : 0)).fill(x) as number[]));
    } else n = guess !== null && chance(rng, skill * 0.6) ? guess : rng.pick([1, 2, 3, 4, 4, 5, 6, 6]);
    return { action: { type: 'throw', n }, delay: 900 + think(rng, 900) };
  },
};

// ── Would You Rather ─────────────────────────────────────────────────────────
export const wyrBot: BotBrain = {
  key: (v: WyrState, id) => (v.phase === 'voting' && !v.rounds[v.round]!.votes[id] ? `r${v.round}` : null),
  plan({ rng }) {
    const choice = rng.pick(['a', 'b'] as const);
    // People mostly assume others think like them.
    return { action: { type: 'vote', choice, predict: chance(rng, 0.62) ? choice : choice === 'a' ? 'b' : 'a' }, delay: think(rng, 4500) };
  },
};

// ── 20 Questions ─────────────────────────────────────────────────────────────
const SECRETS = Object.values(TWENTY_Q_SECRETS).flat() as string[];
const bare = (s: string) => normalizeText(s).replace(/^(a|an|the) /, '');
/** Answer a typed question about a secret. Unknown questions get an honest "don't know". */
export function answerQuestion(text: string, secret: string): 'yes' | 'no' | 'sometimes' | 'unknown' {
  const t = normalizeText(text);
  const exact = FACTS.find((f) => normalizeText(f.q) === t);
  if (exact) return factAnswer(exact, secret);
  if (t.split(' ').includes(bare(secret))) return 'yes';
  if (SECRETS.some((x) => t.endsWith(` ${bare(x)}`) && bare(x) !== bare(secret))) return 'no';
  const f = FACTS.find((x) => x.ask.test(t));
  if (!f) return 'unknown';
  const a = factAnswer(f, secret);
  // "Is it small?" matches the size question but asks the opposite.
  const flip = (/\b(small|smaller|tiny|light)\b/.test(t) && f.q.includes('bigger')) || /\b(not|isnt|never|dead)\b/.test(t);
  return flip && a !== 'sometimes' ? (a === 'yes' ? 'no' : 'yes') : a;
}

export const twentyQBot: BotBrain = {
  key(v: TwentyQState, id) {
    // A bot never holds people back from giving up.
    if (v.giveUp?.length && v.answerer !== id && !v.giveUp.includes(id)) return `quit${v.round}:${v.used}:${v.giveUp.length}`;
    if (v.phase === 'secret' || v.phase === 'answering') return v.answerer === id ? `${v.phase}${v.round}:${v.used}` : null;
    return v.phase === 'asking' && v.players[v.turn] === id ? `ask${v.round}:${v.used}` : null;
  },
  plan({ view, id, skill, rng }) {
    const s = view as TwentyQState;
    if (s.giveUp?.length && s.answerer !== id && !s.giveUp.includes(id)) return { action: { type: 'give-up', agree: true }, delay: think(rng, 1200) };
    if (s.phase === 'secret') return { action: { type: 'random' }, delay: think(rng, 2200) };
    if (s.phase === 'answering') {
      const e = s.log.at(-1)!;
      if (e.kind === 'guess') return { action: { type: 'answer', answer: bare(e.text).includes(bare(s.secret)) ? 'correct' : 'wrong' }, delay: think(rng, 1200) };
      return { action: { type: 'answer', answer: answerQuestion(e.text, s.secret) }, delay: think(rng, 1500) };
    }
    const known = s.log.flatMap((e) => {
      const f = FACTS.find((x) => x.q === e.text);
      return f && (e.answer === 'yes' || e.answer === 'no') ? [{ f, a: e.answer }] : [];
    });
    const wrong = s.log.filter((e) => e.kind === 'guess').map((e) => bare(e.text));
    // Allow one contradiction: people disagree about what counts as "big".
    const misses = (x: string) => known.filter(({ f, a }) => { const t = factAnswer(f, x); return t !== 'sometimes' && t !== a; }).length;
    const open = SECRETS.filter((x) => !wrong.includes(bare(x)));
    const best = Math.min(...open.map(misses));
    const fits = open.filter((x) => misses(x) === best);
    const asked = new Set(s.log.map((e) => e.text));
    const qs = FACTS.filter((f) => !asked.has(f.q));
    const split = (f: (typeof FACTS)[number]) => Math.abs(fits.filter((x) => factAnswer(f, x) === 'yes').length / fits.length - 0.5);
    const useful = qs.filter((f) => split(f) < 0.5).sort((a, b) => split(a) - split(b));
    const guessNow = fits.length <= 1 || !useful.length || s.used >= s.cfg.questions - 1 || (fits.length <= 3 && chance(rng, 0.35 + (1 - skill) * 0.3));
    if (guessNow) return { action: { type: 'guess', text: rng.pick(fits.length ? fits : SECRETS) }, delay: think(rng, 3000) };
    const pick = chance(rng, 0.25 + skill * 0.75) ? useful[0]! : rng.pick(useful);
    return { action: { type: 'ask', text: pick.q }, delay: think(rng, 2800) };
  },
};

// ── Dumb Charades ────────────────────────────────────────────────────────────
interface CharadesView extends Omit<CharadesState, 'turn'> { turn: (NonNullable<CharadesState['turn']> & { shape: number[]; packLabel: string }) | null }
const PROMPTS = Object.values(CHARADES_PACKS).flatMap((p) => (p.prompts as readonly string[]).map((prompt) => ({ prompt, label: p.label as string })));
export const charadesBot: BotBrain = {
  key(v: CharadesView, id) {
    const t = v.turn;
    if (!t) return null;
    if (v.phase === 'ready') return t.actor === id ? `ready${v.turnIndex}` : null;
    if (v.phase !== 'acting') return null;
    if (t.actor === id) return `act${v.turnIndex}:${t.clues.length}`;
    if (v.teams && !v.teams.some((m) => m.includes(id) && m.includes(t.actor))) return null;
    return `guess${v.turnIndex}:${t.guesses.filter((g) => g.player === id).length}:${t.clues.length ? 1 : 0}`;
  },
  plan({ view, id, skill, rng, now }) {
    const s = view as CharadesView;
    const t = s.turn!;
    if (s.phase === 'ready') return { action: { type: 'start' }, delay: think(rng, 1800) };
    if (t.actor === id) {
      const words = Math.min(5, t.shape.length);
      const label = t.packLabel.toLowerCase();
      const opening = [label.includes('movie') ? 'movie' : label.includes('animal') ? 'animal' : label.includes('action') ? 'action' : 'whole-thing', `words-${words}`];
      const clues = charadesClues(t.prompt).filter((x) => CHARADES_TOKENS.has(x));
      const steps = [opening, ...clues.map((c) => [c]), clues];
      const next = (steps[t.clues.length] ?? [rng.pick(clues.length ? clues : ['❓'])]).filter((x) => CHARADES_TOKENS.has(x));
      return { action: { type: 'clue', tokens: next.length ? next : ['❓'] }, delay: t.clues.length ? think(rng, 5200) : 900 };
    }
    // Guessing from the word lengths, the category and any clues so far. No clues yet: wait and watch.
    const running = now - (t.startedAt ?? now);
    if (!t.clues.length && running < 18000) return { action: null, delay: 3000 };
    const tried = new Set(t.guesses.map((g) => normalizeText(g.text)));
    const seen = new Set(t.clues.flat());
    const fits = PROMPTS.filter((p) => p.label === t.packLabel && !tried.has(normalizeText(p.prompt)) && promptShape(p.prompt).join() === t.shape.join());
    if (!fits.length) return { action: null, delay: 6000 };
    const match = (p: string) => charadesClues(p).filter((c) => seen.has(c)).length;
    const ranked = fits.map((p) => ({ p: p.prompt, s: match(p.prompt) + rng.next() * (1.6 - skill) })).sort((a, b) => b.s - a.s);
    return { action: { type: 'guess', text: ranked[0]!.p }, delay: think(rng, 5000 + (1 - skill) * 6000) };
  },
};

// ── Skribbl ──────────────────────────────────────────────────────────────────
interface DrawView extends Omit<DrawingState, 'word'> { word: string | null; masked: string }
const DRAW_POOL = [...new Set(Object.values(DRAWING_WORDS).flat() as string[])];
export const drawingBot: BotBrain = {
  key(v: DrawView, id) {
    if (v.phase === 'pick') return v.drawer === id ? `pick${v.turnIndex}` : null;
    if (v.phase === 'reveal') return v.drawer !== id && v.ratings[id] === undefined ? `rate${v.turnIndex}` : null;
    if (v.phase !== 'draw') return null;
    if (v.drawer === id) return `draw${v.turnIndex}`;
    return v.solvedBy.includes(id) ? null : `guess${v.turnIndex}:${v.guesses.filter((g) => g.player === id).length}`;
  },
  plan({ view, id, skill, rng, mem }) {
    const s = view as DrawView;
    if (s.phase === 'pick') {
      const can = s.options.map((o, i) => ({ o, i })).filter(({ o }) => SKETCHES[o]);
      return { action: { type: 'pick', word: can.length ? rng.pick(can).i : 0 }, delay: think(rng, 2000) };
    }
    if (s.phase === 'reveal') return { action: { type: 'rate', like: s.strokes.length > 1 || chance(rng, 0.4) }, delay: think(rng, 1300) };
    if (s.drawer === id) {
      if (mem.turn !== s.turnIndex) {
        mem.turn = s.turnIndex;
        mem.steps = sketchActions(s.word ?? '', () => rng.next() - 0.5);
        mem.at = 0;
      }
      const step = (mem.steps as unknown[])[mem.at as number];
      if (!step) return { action: null, delay: 60000 };
      mem.at = (mem.at as number) + 1;
      return { action: step, delay: think(rng, 850) };
    }
    // The bot can't see pictures. It guesses from the letter blanks and hints, once there's a drawing to look at.
    if (s.strokes.length < 3) return { action: null, delay: 2500 };
    const re = new RegExp(`^${[...s.masked].map((c) => (c === '_' ? '[^ ]' : c.replace(/[^a-z0-9 ]/gi, '.'))).join('')}$`);
    const tried = new Set(s.guesses.map((g) => g.text.toLowerCase()));
    const fits = DRAW_POOL.filter((w) => re.test(w) && !tried.has(w));
    if (!fits.length) return { action: null, delay: 6000 };
    return { action: { type: 'guess', text: rng.pick(fits) }, delay: think(rng, 5500 + (1 - skill) * 8000) };
  },
};

// ── Chinese Whispers ─────────────────────────────────────────────────────────
interface WhisperView extends Omit<WhispersState, 'chains'> { chains: WhispersState['chains'] | number[]; incoming?: string | null }
const SWAPS: Record<string, string[]> = {
  elephant: ['hippo', 'walrus'], pencil: ['pretzel', 'parcel'], principal: ['pigeon', 'plumber'], crows: ['cows', 'clowns'], samosa: ['mimosa', 'pyjama'], penguin: ['pumpkin', 'pelican'], school: ['spoon', 'stool'], library: ['lavatory', 'bakery'],
  grandmother: ['grand master', 'goalkeeper'], scooter: ['scooby snack', 'tractor'], teacher: ['creature', 'preacher'], cat: ['hat', 'bat'], clouds: ['crowds', 'clowns'], umbrella: ['cinderella', 'gorilla'], morning: ['warning', 'moaning'], golden: ['frozen', 'olden'],
  dance: ['pants', 'dense'], never: ['clever', 'almost'], surprise: ['fried rice', 'surf ride'], free: ['three', 'fleet of'], moonlight: ['goon fight', 'mint'], holiday: ['jolly day', 'hollow bay'],
};
function mutate(text: string, skill: number, rng: { next(): number; pick<T>(a: readonly T[]): T }): string {
  const words = text.split(' ');
  const out = words.map((w) => {
    const k = w.toLowerCase().replace(/[^a-z]/g, '');
    const base = SWAPS[k] ? k : SWAPS[k.replace(/s$/, '')] ? k.replace(/s$/, '') : null;
    return base && rng.next() < 0.75 - skill * 0.35 ? rng.pick(SWAPS[base]!) : w;
  });
  if (out.length > 6 && rng.next() < 0.6 - skill * 0.4) out.splice(1 + Math.floor(rng.next() * (out.length - 2)), 1);
  if (out.join(' ') === text && words.length > 3 && rng.next() < 0.5) out.splice(-1, 1, rng.pick(['probably', 'on Tuesdays', 'with custard', 'apparently']));
  return out.join(' ').slice(0, 140);
}
export const whispersBot: BotBrain = {
  key(v: WhisperView, id) {
    if (v.phase === 'write-first' || v.phase === 'write') return v.submitted.includes(id) ? null : `${v.phase}${v.step}`;
    return v.phase === 'reveal' && !v.votes[id] ? 'vote' : null;
  },
  observe({ view, mem }) {
    const v = view as WhisperView;
    if (v.phase === 'peek' && v.incoming) mem.heard = v.incoming;
  },
  plan({ view, id, skill, rng, mem, words }) {
    const v = view as WhisperView;
    if (v.phase === 'write-first') return { action: { type: 'write', text: (words?.fresh ?? rng.pick)(WHISPER_STARTERS as readonly string[]) }, delay: think(rng, 6000) };
    if (v.phase === 'write') return { action: { type: 'write', text: mutate((mem.heard as string) ?? 'Something about a penguin', skill, rng) }, delay: think(rng, 7000) };
    const lines = (v.chains as WhispersState['chains']).flatMap((c, chain) => c.map((x, step) => ({ chain, step, x, prev: c[step - 1]?.text })));
    const others = lines.filter((q) => q.x.author !== id);
    const changed = others.filter((q) => q.prev && q.prev !== q.x.text && !q.x.auto);
    const q = rng.pick(changed.length ? changed : others);
    return { action: { type: 'vote', chain: q.chain, step: q.step }, delay: think(rng, 6000) };
  },
};

// ── Truth or Dare ────────────────────────────────────────────────────────────
export const truthOrDareBot: BotBrain = {
  key(v: TruthOrDareState, id) {
    const t = v.turn;
    if (!t) return null;
    if (v.phase === 'judge') return t.player !== id && !(id in t.judges) ? `j${v.history.length}` : null;
    // Bots are never picked to ask, but a brain standing in for a person (tests) can be.
    if (v.phase === 'write') return t.asker === id ? `w${v.history.length}` : null;
    return t.player === id ? `${v.phase}${v.history.length}` : null;
  },
  plan({ view, rng }) {
    const s = view as TruthOrDareState;
    const t = s.turn!;
    if (s.phase === 'choose') return { action: { type: 'choose', kind: chance(rng, 0.7) ? 'truth' : 'dare' }, delay: think(rng, 2200) };
    if (s.phase === 'write') return { action: { type: 'pack' }, delay: think(rng, 3000) };
    if (s.phase === 'judge') return { action: { type: 'judge', ok: true }, delay: think(rng, 2000) };
    // A question a friend wrote deserves a pause before the answer.
    const truth = BOT_TRUTHS.find(([re]) => re.test(t.prompt ?? ''))?.[1] ?? 'That’s classified. Fine: I practise when nobody’s online.';
    const dare = rng.pick(['*does it, badly, with total commitment* 🤖', '*completes the dare in a very small robot voice*', '*attempts it. A fuse blows. Counts it anyway.* 💥']);
    return { action: { type: 'done' }, delay: think(rng, 6000), say: t.kind === 'truth' ? truth : dare };
  },
};

// ── Antakshari ───────────────────────────────────────────────────────────────
export const antakshariBot: BotBrain = {
  key(v: AntakshariState, id) {
    const mine = v.teams[0].includes(id) ? 0 : 1;
    if (v.phase === 'sing') return v.team === mine ? `s${v.log.length}` : null;
    return v.phase === 'judge' && v.team !== mine && !(id in v.judges) ? `j${v.log.length}` : null;
  },
  plan({ view, skill, rng, now }) {
    const s = view as AntakshariState;
    const left = (s.deadline ?? now + 20000) - now;
    if (s.phase === 'judge') return { action: { type: 'judge', ok: !looksFake(s.pending?.line ?? '') }, delay: think(rng, 2600) };
    const sung = new Set(s.log.filter((e) => e.accepted).map((e) => normalizeText(e.line)));
    const pool = SONG_TITLES.filter((t) => t[0] === s.letter && !sung.has(normalizeText(t)));
    if (!pool.length || chance(rng, (1 - skill) * 0.3)) return { action: null, delay: left + 3000 };
    return { action: { type: 'sing', line: rng.pick(pool) }, delay: Math.min(left * 0.8, think(rng, 5000 + (1 - skill) * 6000)) };
  },
};
