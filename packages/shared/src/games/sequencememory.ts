import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Sequence Memory: tiles light up in order; repeat the sequence. Each level adds one more
 * tile. Everyone plays the same sequence at the same time; a mistake costs a life. The
 * sequence is only sent to clients while it's being shown.
 */

const START_LENGTH = 3;
const MAX_LEVEL = 40;
const RESULT_MS = 1400;

const config = z.object({
  grid: z.union([z.literal(3), z.literal(4)]).default(3),
  lives: z.number().int().min(1).max(3).default(2),
  speed: z.enum(['relaxed', 'normal', 'fast']).default('normal'),
});
export type SequenceConfig = z.infer<typeof config>;
export const FLASH_MS = { relaxed: 750, normal: 560, fast: 400 } as const;

const action = z.object({ type: z.literal('tap'), tile: z.number().int().min(0).max(15) });
export type SequenceAction = z.infer<typeof action>;

export interface SeqPlayer { lives: number; progress: number; status: 'playing' | 'done' | 'failed'; best: number; out: boolean }

export interface SequenceState {
  cfg: SequenceConfig;
  names: Record<string, string>;
  players: string[];
  level: number;
  sequence: number[];
  phase: 'show' | 'input' | 'result' | 'done';
  showStart: number;
  seq: Record<string, SeqPlayer>;
  left: string[];
  deadline: number | null;
}

const showMs = (s: Pick<SequenceState, 'cfg' | 'sequence'>) => 600 + s.sequence.length * FLASH_MS[s.cfg.speed];
const inputMs = (s: Pick<SequenceState, 'sequence'>) => 4000 + s.sequence.length * 1100;

export const sequenceMemory: GameModule<SequenceState, SequenceAction, SequenceConfig> = {
  meta: {
    id: 'sequence-memory',
    name: 'Sequence Memory',
    tagline: 'Watch the lights. Repeat them. One more every round.',
    category: 'party',
    minPlayers: 1,
    maxPlayers: 10,
    difficulty: 'medium',
    avgMinutes: 4,
    accent: 'purple',
    rules: [
      'Watch the tiles light up, then tap them back in the same order.',
      'Every level adds one more tile to the sequence.',
      'A wrong tap or running out of time costs a life. Last memory standing wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 1 && players.length <= 10, 'Sequence Memory is for 1–10 players');
    const tiles = cfg.grid * cfg.grid;
    const s: SequenceState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: players.map((p) => p.id),
      level: 1,
      sequence: Array.from({ length: START_LENGTH }, () => ctx.rng.int(0, tiles - 1)),
      phase: 'show',
      showStart: ctx.now + 800,
      seq: Object.fromEntries(players.map((p) => [p.id, { lives: cfg.lives, progress: 0, status: 'playing', best: 0, out: false }])),
      left: [],
      deadline: null,
    };
    s.deadline = s.showStart + showMs(s);
    return s;
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase === 'input', state.phase === 'show' ? 'Watch first!' : 'Wait for the next sequence');
    const me = state.seq[playerId];
    assertGame(me && !me.out && !state.left.includes(playerId), 'You’re out — cheer the others on');
    assertGame(me.status === 'playing', 'You’re done for this level');
    assertGame(act.tile < state.cfg.grid * state.cfg.grid, 'That tile isn’t on the board');
    const s = structuredClone(state);
    const p = s.seq[playerId]!;
    if (s.sequence[p.progress] === act.tile) {
      p.progress += 1;
      if (p.progress >= s.sequence.length) {
        p.status = 'done';
        p.best = Math.max(p.best, s.level);
      }
    } else fail(p);
    return levelOver(s) ? result(s, ctx.now) : s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'show') {
      s.phase = 'input';
      s.deadline = ctx.now + inputMs(s);
      return s;
    }
    if (s.phase === 'input') {
      for (const p of active(s)) if (s.seq[p]!.status === 'playing') fail(s.seq[p]!);
      return result(s, ctx.now);
    }
    // Next level.
    const alive = active(s);
    // Solo runs until you're out; with friends, the last memory standing wins.
    if (alive.length === 0 || s.level >= MAX_LEVEL || (s.players.length > 1 && alive.length <= 1)) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    s.level += 1;
    s.sequence.push(ctx.rng.int(0, s.cfg.grid * s.cfg.grid - 1));
    for (const p of alive) {
      s.seq[p]!.progress = 0;
      s.seq[p]!.status = 'playing';
    }
    s.phase = 'show';
    s.showStart = ctx.now + 500;
    s.deadline = s.showStart + showMs(s);
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    s.seq[playerId]!.out = true;
    if (active(s).length === 0) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    return s.phase === 'input' && levelOver(s) ? result(s, ctx.now) : s;
  },

  view(s) {
    // Only reveal the sequence while it is being shown.
    return { ...s, sequence: s.phase === 'show' || s.phase === 'done' ? s.sequence : [], length: s.sequence.length };
  },

  activePlayers: (s) => (s.phase === 'input' ? active(s).filter((p) => s.seq[p]!.status === 'playing') : []),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const scores = Object.fromEntries(s.players.map((p) => [p, s.seq[p]!.best]));
    const stats = Object.fromEntries(s.players.map((p) => [p, { level: s.seq[p]!.best }]));
    if (s.players.length === 1) return { winners: [], draw: false, solo: true, scores, stats, summary: `Reached level ${scores[s.players[0]!]}` };
    const eligible = s.players.filter((p) => !s.left.includes(p));
    // Best level first, lives left as tie-break.
    const r = rankOutcome(Object.fromEntries(eligible.map((p) => [p, s.seq[p]!.best * 10 + s.seq[p]!.lives])), eligible);
    if (r.draw) return { winners: [], draw: true, scores, stats, summary: `Tied at level ${Math.floor(r.top / 10)}` };
    const w = r.winners[0]!;
    return { winners: r.winners, draw: false, scores, stats, summary: `${s.names[w]} remembered ${s.seq[w]!.best + START_LENGTH - 1} tiles in a row` };
  },
};

const active = (s: SequenceState) => s.players.filter((p) => !s.left.includes(p) && !s.seq[p]!.out);

function fail(p: SeqPlayer) {
  p.status = 'failed';
  p.lives -= 1;
  if (p.lives <= 0) p.out = true;
}

const levelOver = (s: SequenceState) => active(s).every((p) => s.seq[p]!.status !== 'playing');

function result(s: SequenceState, now: number): SequenceState {
  s.phase = 'result';
  s.deadline = now + RESULT_MS;
  return s;
}
