import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { RACE_PASSAGES } from '../data/typing.js';
import { deal } from '../deal.js';
import { maskProfanity } from '../moderation.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Type Racer: everyone types the same passage. Each completed word is sent to the server,
 * which checks it against the passage and timestamps it, so speed and finish order are
 * measured by the server, not the browser.
 */

const COUNTDOWN_MS = 3500;
/** Faster than this (words per minute) is treated as a script, not a person. */
export const MAX_HUMAN_WPM = 260;

const config = z.object({
  maxSeconds: z.number().int().min(60).max(300).default(150),
  custom: z.string().trim().max(400).optional(),
});
export type TypeRacerConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('word'), index: z.number().int().min(0).max(200), word: z.string().max(40) });
export type TypeRacerAction = z.infer<typeof action>;

export interface Racer { progress: number; chars: number; finishedAt: number | null; place: number | null; wpm: number }

export interface TypeRacerState {
  cfg: TypeRacerConfig;
  names: Record<string, string>;
  players: string[];
  passage: string;
  words: string[];
  phase: 'countdown' | 'race' | 'done';
  startAt: number;
  racers: Record<string, Racer>;
  left: string[];
  deadline: number | null;
}

export const wpmOf = (chars: number, ms: number) => (ms <= 0 ? 0 : Math.round((chars / 5) / (ms / 60000)));

export const typeRacer: GameModule<TypeRacerState, TypeRacerAction, TypeRacerConfig> = {
  meta: {
    id: 'type-racer',
    name: 'Type Racer',
    tagline: 'Same passage, everybody racing. Fingers on the keys.',
    category: 'word',
    minPlayers: 2,
    maxPlayers: 10,
    difficulty: 'medium',
    avgMinutes: 2,
    accent: 'blue',
    rules: [
      'Everyone gets the same passage. When the lights go green, type it as fast as you can.',
      'Each word must be typed exactly, including capitals and punctuation, before you move to the next.',
      'Your car moves with every word. First to the finish wins; speed is measured in words per minute.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 10, 'Type Racer needs 2–10 players');
    const passage = (cfg.custom && cfg.custom.split(/\s+/).length >= 8 ? maskProfanity(cfg.custom) : deal(ctx, RACE_PASSAGES)[0]!).replace(/\s+/g, ' ').trim();
    const startAt = ctx.now + COUNTDOWN_MS;
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: players.map((p) => p.id),
      passage,
      words: passage.split(' '),
      phase: 'countdown',
      startAt,
      racers: Object.fromEntries(players.map((p) => [p.id, { progress: 0, chars: 0, finishedAt: null, place: null, wpm: 0 }])),
      left: [],
      deadline: startAt,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase !== 'done', 'The race is over');
    assertGame(ctx.now >= state.startAt, 'Wait for the green light');
    const r = state.racers[playerId];
    assertGame(r && !state.left.includes(playerId), 'You’re not in this race');
    assertGame(r.finishedAt === null, 'You already finished');
    assertGame(act.index === r.progress, 'Out of sync — keep typing');
    assertGame(act.word === state.words[act.index], 'That word doesn’t match');
    const s = structuredClone(state);
    if (s.phase === 'countdown') s.phase = 'race';
    const me = s.racers[playerId]!;
    me.chars += act.word.length + (act.index < s.words.length - 1 ? 1 : 0);
    const elapsed = ctx.now - s.startAt;
    // Bursts on a short word can look fast; only judge after a few words.
    assertGame(me.progress < 3 || wpmOf(me.chars, elapsed) <= MAX_HUMAN_WPM, 'That’s faster than humanly possible');
    me.progress += 1;
    me.wpm = wpmOf(me.chars, elapsed);
    if (me.progress >= s.words.length) {
      me.finishedAt = ctx.now;
      me.place = Object.values(s.racers).filter((x) => x.finishedAt !== null).length;
    }
    return maybeFinish(s);
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'countdown') {
      s.phase = 'race';
      s.deadline = s.startAt + s.cfg.maxSeconds * 1000;
      return s;
    }
    // Time's up: settle everyone's current speed.
    for (const r of Object.values(s.racers)) if (r.finishedAt === null) r.wpm = wpmOf(r.chars, ctx.now - s.startAt);
    s.phase = 'done';
    s.deadline = null;
    return s;
  },

  removePlayer(state, playerId) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.players.length - s.left.length < 1) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    return maybeFinish(s);
  },

  view: (s) => s,
  activePlayers: (s) => (s.phase === 'done' ? [] : s.players.filter((p) => !s.left.includes(p) && s.racers[p]!.finishedAt === null)),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const eligible = s.players.filter((p) => !s.left.includes(p));
    // Finishers by place, then non-finishers by progress, then speed.
    const rank = (p: string) => {
      const r = s.racers[p]!;
      return r.place !== null ? 100000 - r.place * 1000 : r.progress * 10 + r.wpm / 1000;
    };
    const scores = Object.fromEntries(s.players.map((p) => [p, s.racers[p]!.wpm]));
    const r = rankOutcome(Object.fromEntries(eligible.map((p) => [p, rank(p)])), eligible);
    const stats = Object.fromEntries(s.players.map((p) => [p, { wpm: s.racers[p]!.wpm, place: s.racers[p]!.place ?? 0 }]));
    if (r.draw) return { winners: [], draw: true, scores, summary: 'A dead heat!', stats };
    const w = r.winners[0]!;
    return { winners: r.winners, draw: false, scores, summary: `${s.names[w]} won at ${s.racers[w]!.wpm} WPM`, stats };
  },
};

function maybeFinish(s: TypeRacerState): TypeRacerState {
  const racing = s.players.filter((p) => !s.left.includes(p));
  if (racing.every((p) => s.racers[p]!.finishedAt !== null)) {
    s.phase = 'done';
    s.deadline = null;
  }
  return s;
}
