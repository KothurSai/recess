import { z } from 'zod';
import { assertGame, normalizeText, type GameModule } from '../engine.js';
import { DRAWING_WORDS } from '../data/packs.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Guess the Drawing. Players take turns drawing a secret word; everyone else types guesses.
 * Strokes are sent as small batches of points on a 1000×1000 canvas and validated on the
 * server (bounded coordinates, colours from a fixed palette, a cap on total ink per turn).
 * Faster correct guesses score more; the drawer scores for every correct guess.
 * Letters of the word are revealed as hints at 50% and 75% of the clock.
 */

export const DRAW_COLOURS = ['#1e2b5c', '#e04a4f', '#2e9a68', '#4f7cff', '#f2894a', '#8c6cf0', '#f5c842', '#7d5a3c', '#ffffff'] as const;
const MAX_POINTS_PER_TURN = 3000;

const config = z.object({
  difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
  turnsEach: z.number().int().min(1).max(3).default(1),
  drawSeconds: z.number().int().min(30).max(150).default(80),
});
export type DrawingConfig = z.infer<typeof config>;

const point = z.tuple([z.number().int().min(0).max(1000), z.number().int().min(0).max(1000)]);
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pick'), word: z.number().int().min(0).max(2) }),
  z.object({ type: z.literal('stroke'), id: z.string().min(1).max(24), colour: z.number().int().min(0).max(DRAW_COLOURS.length - 1), width: z.number().int().min(2).max(40), points: z.array(point).min(1).max(48) }),
  z.object({ type: z.literal('undo') }),
  z.object({ type: z.literal('clear') }),
  z.object({ type: z.literal('guess'), text: z.string().trim().min(1).max(40) }),
]);
export type DrawingAction = z.infer<typeof action>;

export interface Stroke { id: string; colour: number; width: number; points: [number, number][] }
export interface Guess { player: string; text: string; correct: boolean; close: boolean; at: number }

export interface DrawingState {
  cfg: DrawingConfig;
  names: Record<string, string>;
  players: string[];
  queue: string[];
  turnIndex: number;
  phase: 'pick' | 'draw' | 'reveal' | 'done';
  drawer: string;
  options: string[];
  word: string;
  strokes: Stroke[];
  ink: number;
  guesses: Guess[];
  solvedBy: string[];
  hints: number[];
  startedAt: number | null;
  scores: Record<string, number>;
  left: string[];
  deadline: number | null;
}

const PICK_SECONDS = 15;
const REVEAL_MS = 5000;

const norm = (s: string) => normalizeText(s).replace(/ /g, '');
function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length]![b.length]!;
}

export const guessTheDrawing: GameModule<DrawingState, DrawingAction, DrawingConfig> = {
  meta: {
    id: 'guess-the-drawing',
    name: 'Guess the Drawing',
    tagline: 'Draw on the board, everyone guesses.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 10,
    difficulty: 'easy',
    avgMinutes: 10,
    accent: 'blue',
    rules: [
      'Players take turns drawing. The drawer picks one of three secret words.',
      'Everyone else types guesses. No writing letters in the drawing!',
      'Guess faster for more points. The drawer scores for every correct guess.',
      'Stuck? Letters of the word are revealed as hints as time runs out.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 10, 'Guess the Drawing needs 2–10 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    const s: DrawingState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: order,
      queue: Array.from({ length: cfg.turnsEach }, () => order).flat(),
      turnIndex: 0,
      phase: 'pick',
      drawer: order[0]!,
      options: [],
      word: '',
      strokes: [],
      ink: 0,
      guesses: [],
      solvedBy: [],
      hints: [],
      startedAt: null,
      scores: Object.fromEntries(order.map((p) => [p, 0])),
      left: [],
      deadline: null,
    };
    return beginTurn(s, ctx.rng, ctx.now);
  },

  apply(state, playerId, act, ctx) {
    const s = structuredClone(state);
    const isDrawer = s.drawer === playerId;
    switch (act.type) {
      case 'pick':
        assertGame(s.phase === 'pick' && isDrawer, 'Only the drawer picks the word');
        return startDrawing(s, s.options[act.word]!, ctx.now);
      case 'stroke': {
        assertGame(s.phase === 'draw' && isDrawer, 'Only the drawer can draw');
        assertGame(s.ink + act.points.length <= MAX_POINTS_PER_TURN, 'The board is full — clear it or keep it simple');
        const existing = s.strokes.find((st) => st.id === act.id);
        // A long stroke arrives in several batches with the same id; append to it.
        if (existing) existing.points.push(...act.points);
        else s.strokes.push({ id: act.id, colour: act.colour, width: act.width, points: act.points });
        s.ink += act.points.length;
        return s;
      }
      case 'undo':
        assertGame(s.phase === 'draw' && isDrawer, 'Only the drawer can undo');
        s.strokes.pop();
        return s;
      case 'clear':
        assertGame(s.phase === 'draw' && isDrawer, 'Only the drawer can clear');
        s.strokes = [];
        return s;
      case 'guess': {
        assertGame(s.phase === 'draw', 'Wait for the drawing to start');
        assertGame(!isDrawer, 'You’re drawing!');
        assertGame(!s.solvedBy.includes(playerId), 'You already got it');
        const recent = s.guesses.filter((g) => g.player === playerId && ctx.now - g.at < 700);
        assertGame(!recent.length, 'Slow down a little!');
        const correct = norm(act.text) === norm(s.word);
        const close = !correct && editDistance(norm(act.text), norm(s.word)) <= 1;
        s.guesses.push({ player: playerId, text: act.text, correct, close, at: ctx.now });
        if (s.guesses.length > 150) s.guesses.splice(0, s.guesses.length - 150);
        if (correct) {
          const total = s.cfg.drawSeconds * 1000;
          const left = Math.max(0, (s.deadline ?? ctx.now) - ctx.now);
          s.scores[playerId] = (s.scores[playerId] ?? 0) + 50 + Math.round((left / total) * 100);
          s.scores[s.drawer] = (s.scores[s.drawer] ?? 0) + 25;
          s.solvedBy.push(playerId);
          if (guessers(s).every((p) => s.solvedBy.includes(p))) return reveal(s, ctx.now);
        }
        return s;
      }
    }
  },

  deadline(s) {
    if (s.phase === 'done' || s.deadline === null) return null;
    if (s.phase !== 'draw' || !s.startedAt) return s.deadline;
    // Hint timers: 50% and 75% through the round.
    const total = s.cfg.drawSeconds * 1000;
    const marks = [0.5, 0.75].map((f) => s.startedAt! + total * f).filter((_, i) => s.hints.length <= i);
    return Math.min(s.deadline, ...marks);
  },

  tick(state, ctx) {
    const dl = guessTheDrawing.deadline(state);
    if (state.phase === 'done' || dl === null || ctx.now < dl) return state;
    const s = structuredClone(state);
    if (s.phase === 'pick') return startDrawing(s, ctx.rng.pick(s.options), ctx.now);
    if (s.phase === 'draw') {
      if (ctx.now < s.deadline!) {
        // Reveal one more letter as a hint.
        const hidden = [...s.word].map((c, i) => (c !== ' ' && !s.hints.includes(i) ? i : -1)).filter((i) => i >= 0);
        if (hidden.length > 1) s.hints.push(ctx.rng.pick(hidden));
        else s.hints.push(-1);
        return s;
      }
      return reveal(s, ctx.now);
    }
    if (s.phase === 'reveal') {
      s.turnIndex += 1;
      return beginTurn(s, ctx.rng, ctx.now);
    }
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.players.length - s.left.length < 2) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    if (s.drawer === playerId && (s.phase === 'pick' || s.phase === 'draw')) return reveal(s, ctx.now);
    if (s.phase === 'draw' && guessers(s).every((p) => s.solvedBy.includes(p))) return reveal(s, ctx.now);
    return s;
  },

  view(s, viewer) {
    const isDrawer = viewer === s.drawer;
    const secret = (s.phase === 'pick' || s.phase === 'draw') && !isDrawer && !(viewer && s.solvedBy.includes(viewer));
    const masked = [...s.word].map((c, i) => (c === ' ' ? ' ' : s.hints.includes(i) ? c : '_')).join('');
    return {
      ...s,
      word: secret ? null : s.word,
      masked,
      options: isDrawer ? s.options : [],
      // Correct guesses are hidden from people still guessing.
      guesses: s.guesses.map((g) => (g.correct && secret ? { ...g, text: '' } : g)),
    };
  },

  activePlayers(s) {
    if (s.phase === 'pick') return [s.drawer];
    if (s.phase === 'draw') return [s.drawer, ...guessers(s).filter((p) => !s.solvedBy.includes(p))];
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const r = rankOutcome(s.scores, s.players.filter((p) => !s.left.includes(p)));
    return { winners: r.winners, draw: r.draw, scores: s.scores, summary: r.draw ? `Tie at ${r.top} points` : `${s.names[r.winners[0]!]} wins with ${r.top} points` };
  },
};

const guessers = (s: DrawingState) => s.players.filter((p) => p !== s.drawer && !s.left.includes(p));

function beginTurn(s: DrawingState, rng: { shuffle<T>(a: readonly T[]): T[]; pick<T>(a: readonly T[]): T }, now: number): DrawingState {
  while (s.turnIndex < s.queue.length && s.left.includes(s.queue[s.turnIndex]!)) s.turnIndex++;
  if (s.turnIndex >= s.queue.length) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  s.drawer = s.queue[s.turnIndex]!;
  const level = s.cfg.difficulty === 'mixed' ? rng.pick(['easy', 'medium', 'hard'] as const) : s.cfg.difficulty;
  s.options = rng.shuffle(DRAWING_WORDS[level] as readonly string[]).slice(0, 3);
  s.word = '';
  s.strokes = [];
  s.ink = 0;
  s.guesses = [];
  s.solvedBy = [];
  s.hints = [];
  s.startedAt = null;
  s.phase = 'pick';
  s.deadline = now + PICK_SECONDS * 1000;
  return s;
}

function startDrawing(s: DrawingState, word: string, now: number): DrawingState {
  s.word = word;
  s.phase = 'draw';
  s.startedAt = now;
  s.deadline = now + s.cfg.drawSeconds * 1000;
  return s;
}

function reveal(s: DrawingState, now: number): DrawingState {
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}
