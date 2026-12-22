import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { TEST_WORDS } from '../data/typing.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';
import { MAX_HUMAN_WPM, wpmOf } from './typeracer.js';

/**
 * Typing Test: a timed run over a stream of common words, solo or against friends on the
 * same word list. Each word is submitted on space and marked right or wrong by the server.
 * WPM counts only correctly typed characters; accuracy is correct words / words typed.
 */

const COUNTDOWN_MS = 3000;
const WORDS = 240;

const config = z.object({
  seconds: z.union([z.literal(15), z.literal(30), z.literal(60), z.literal(120)]).default(30),
});
export type TypingTestConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('word'), text: z.string().max(40) });
export type TypingTestAction = z.infer<typeof action>;

export interface Typist { index: number; correct: number; wrong: number; chars: number; marks: boolean[]; wpm: number; accuracy: number }

export interface TypingTestState {
  cfg: TypingTestConfig;
  names: Record<string, string>;
  players: string[];
  words: string[];
  phase: 'countdown' | 'typing' | 'done';
  startAt: number;
  endAt: number;
  typists: Record<string, Typist>;
  left: string[];
  deadline: number | null;
}

export const typingTest: GameModule<TypingTestState, TypingTestAction, TypingTestConfig> = {
  meta: {
    id: 'typing-test',
    name: 'Typing Test',
    tagline: 'How fast are you really? 30 seconds to find out.',
    category: 'word',
    minPlayers: 1,
    maxPlayers: 10,
    difficulty: 'easy',
    avgMinutes: 1,
    accent: 'green',
    rules: [
      'Type the words as they appear and press space after each one.',
      'Only correctly typed words count towards your speed (WPM).',
      'Play alone to set a personal best, or with friends on the same words.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 1 && players.length <= 10, 'Typing Test is for 1–10 players');
    const words = Array.from({ length: WORDS }, () => ctx.rng.pick(TEST_WORDS));
    const startAt = ctx.now + COUNTDOWN_MS;
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: players.map((p) => p.id),
      words,
      phase: 'countdown',
      startAt,
      endAt: startAt + cfg.seconds * 1000,
      typists: Object.fromEntries(players.map((p) => [p.id, { index: 0, correct: 0, wrong: 0, chars: 0, marks: [], wpm: 0, accuracy: 100 }])),
      left: [],
      deadline: startAt,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase !== 'done' && ctx.now < state.endAt, 'Time’s up');
    assertGame(ctx.now >= state.startAt, 'Wait for the countdown');
    const t = state.typists[playerId];
    assertGame(t && !state.left.includes(playerId), 'You’re not in this test');
    assertGame(t.index < state.words.length, 'You typed every word!');
    const s = structuredClone(state);
    if (s.phase === 'countdown') s.phase = 'typing';
    const me = s.typists[playerId]!;
    const ok = act.text.trim() === s.words[me.index];
    me.marks.push(ok);
    if (ok) {
      me.correct += 1;
      me.chars += s.words[me.index]!.length + 1;
    } else me.wrong += 1;
    me.index += 1;
    const elapsed = ctx.now - s.startAt;
    me.wpm = wpmOf(me.chars, elapsed);
    assertGame(me.index < 4 || me.wpm <= MAX_HUMAN_WPM, 'That’s faster than humanly possible');
    me.accuracy = Math.round((me.correct / me.index) * 100);
    return s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'countdown') {
      s.phase = 'typing';
      s.deadline = s.endAt;
      return s;
    }
    for (const t of Object.values(s.typists)) t.wpm = wpmOf(t.chars, s.endAt - s.startAt);
    s.phase = 'done';
    s.deadline = null;
    return s;
  },

  removePlayer(state, playerId) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.left.length >= s.players.length) {
      s.phase = 'done';
      s.deadline = null;
    }
    return s;
  },

  view: (s) => s,
  activePlayers: (s) => (s.phase === 'done' ? [] : s.players.filter((p) => !s.left.includes(p))),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const eligible = s.players.filter((p) => !s.left.includes(p));
    const scores = Object.fromEntries(s.players.map((p) => [p, s.typists[p]!.wpm]));
    const stats = Object.fromEntries(s.players.map((p) => [p, { wpm: s.typists[p]!.wpm, accuracy: s.typists[p]!.accuracy }]));
    if (s.players.length === 1) {
      const t = s.typists[s.players[0]!]!;
      return { winners: [], draw: false, solo: true, scores, stats, summary: `${t.wpm} WPM at ${t.accuracy}% accuracy` };
    }
    // Tie-break equal speed on accuracy.
    const r = rankOutcome(Object.fromEntries(eligible.map((p) => [p, s.typists[p]!.wpm * 1000 + s.typists[p]!.accuracy])), eligible);
    if (r.draw) return { winners: [], draw: true, scores, stats, summary: 'Neck and neck!' };
    const w = r.winners[0]!;
    return { winners: r.winners, draw: false, scores, stats, summary: `${s.names[w]} typed ${s.typists[w]!.wpm} WPM` };
  },
};
