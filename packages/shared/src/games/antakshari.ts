import { z } from 'zod';
import { assertGame, normalizeText, type GameModule, type PlayerRef } from '../engine.js';
import { parseWith } from './util.js';

/**
 * Antakshari, two teams. On your team's turn, anyone on the team types the song line they
 * sing (title or first line) starting with the current letter. The other team judges it:
 * if most of them reject it ("that's not a real song!"), it doesn't count and the turn
 * passes. Accepted lines score 10 and the next letter is the last letter of the line.
 * Running out of time passes the turn with the same letter. No repeats.
 * Players sing out loud on a call or in the room; RECESS keeps the letter, timer and score.
 */

const config = z.object({
  turnsPerTeam: z.number().int().min(3).max(15).default(6),
  turnSeconds: z.number().int().min(15).max(90).default(40),
  startLetter: z.string().regex(/^[A-Z]$/).optional(),
});
export type AntakshariConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('sing'), line: z.string().trim().min(3).max(120) }),
  z.object({ type: z.literal('judge'), ok: z.boolean() }),
]);
export type AntakshariAction = z.infer<typeof action>;

export interface AntakshariEntry { team: 0 | 1; singer: string; line: string; letter: string; accepted: boolean | null }

export interface AntakshariState {
  cfg: AntakshariConfig;
  names: Record<string, string>;
  teams: [string[], string[]];
  phase: 'sing' | 'judge' | 'done';
  team: 0 | 1;
  letter: string;
  turnsTaken: [number, number];
  pending: AntakshariEntry | null;
  judges: Record<string, boolean>;
  log: AntakshariEntry[];
  points: [number, number];
  left: string[];
  deadline: number | null;
}

const JUDGE_SECONDS = 15;
const COMMON = 'ABCDEGHJKMNPRSTY'.split('');

/** Next letter = last letter of the line (ignoring punctuation). Rare letters fall back to a common one. */
export function nextLetter(line: string): string {
  const letters = normalizeText(line).replace(/[^a-z]/g, '');
  const last = (letters.at(-1) ?? 'm').toUpperCase();
  return 'QXZ'.includes(last) ? 'M' : last;
}

export const antakshari: GameModule<AntakshariState, AntakshariAction, AntakshariConfig> = {
  meta: {
    id: 'antakshari',
    name: 'Antakshari',
    tagline: 'Sing from the last letter. Team vs team.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 12,
    teams: true,
    difficulty: 'medium',
    avgMinutes: 15,
    accent: 'orange',
    rules: [
      'Two teams take turns. On your turn, sing a song that starts with the current letter.',
      'Type the line you sang so everyone can see it. Anyone on your team can answer.',
      'The other team judges it. If most of them reject it, it doesn’t count.',
      'Accepted songs score 10 points, and the next team must start with the last letter of your line.',
      'No repeats. Run out of time and the turn passes.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 12, 'Antakshari needs 2–12 players');
    const teams = splitTeams(players, ctx.rng.shuffle.bind(ctx.rng));
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      teams,
      phase: 'sing',
      team: ctx.rng.pick([0, 1] as const),
      letter: cfg.startLetter ?? ctx.rng.pick(COMMON),
      turnsTaken: [0, 0],
      pending: null,
      judges: {},
      log: [],
      points: [0, 0],
      left: [],
      deadline: ctx.now + cfg.turnSeconds * 1000,
    };
  },

  apply(state, playerId, act, ctx) {
    const s = structuredClone(state);
    const myTeam = s.teams[0].includes(playerId) ? 0 : s.teams[1].includes(playerId) ? 1 : -1;
    assertGame(myTeam !== -1, 'You’re not on a team');
    if (act.type === 'sing') {
      assertGame(s.phase === 'sing', 'Wait for the judges');
      assertGame(myTeam === s.team, 'It’s the other team’s turn');
      const norm = normalizeText(act.line);
      assertGame(norm[0]?.toUpperCase() === s.letter, `Your song must start with “${s.letter}”`);
      assertGame(!s.log.some((e) => e.accepted && normalizeText(e.line) === norm), 'That one has already been sung');
      s.pending = { team: s.team, singer: playerId, line: act.line, letter: s.letter, accepted: null };
      s.judges = {};
      // With nobody to judge (the other team is empty), accept straight away.
      if (judgesFor(s).length === 0) return settle(s, true, ctx.now);
      s.phase = 'judge';
      s.deadline = ctx.now + JUDGE_SECONDS * 1000;
      return s;
    }
    assertGame(s.phase === 'judge', 'Nothing to judge right now');
    assertGame(myTeam !== s.team, 'You can’t judge your own team');
    s.judges[playerId] = act.ok;
    const judges = judgesFor(s);
    if (judges.every((p) => p in s.judges)) return settle(s, decided(s), ctx.now);
    return s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'judge') return settle(s, decided(s), ctx.now);
    s.log.push({ team: s.team, singer: '', line: '(out of time)', letter: s.letter, accepted: false });
    return passTurn(s, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    s.teams = [s.teams[0].filter((p) => p !== playerId), s.teams[1].filter((p) => p !== playerId)];
    if (!s.teams[0].length || !s.teams[1].length) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    if (s.phase === 'judge' && judgesFor(s).every((p) => p in s.judges)) return settle(s, decided(s), ctx.now);
    return s;
  },

  view: (s) => s,

  activePlayers(s) {
    if (s.phase === 'sing') return s.teams[s.team];
    if (s.phase === 'judge') return judgesFor(s).filter((p) => !(p in s.judges));
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const [a, b] = s.points;
    const scores = Object.fromEntries([...s.teams[0].map((p) => [p, a]), ...s.teams[1].map((p) => [p, b])]);
    const stats = Object.fromEntries(Object.keys(s.names).map((p) => [p, { songs: s.log.filter((e) => e.accepted && e.singer === p).length }]));
    if (a === b) return { winners: [], draw: true, scores, summary: `Teams tied on ${a}`, stats };
    const w = a > b ? 0 : 1;
    return { winners: s.teams[w], draw: false, scores, summary: `Team ${w === 0 ? 'Sur' : 'Taal'} wins ${Math.max(a, b)}–${Math.min(a, b)}`, stats };
  },
};

function splitTeams(players: PlayerRef[], shuffle: (p: PlayerRef[]) => PlayerRef[]): [string[], string[]] {
  const t0 = players.filter((p) => p.team === 0).map((p) => p.id);
  const t1 = players.filter((p) => p.team === 1).map((p) => p.id);
  if (t0.length && t1.length && t0.length + t1.length === players.length) return [t0, t1];
  const order = shuffle(players);
  return [order.filter((_, i) => i % 2 === 0).map((p) => p.id), order.filter((_, i) => i % 2 === 1).map((p) => p.id)];
}

const judgesFor = (s: AntakshariState) => s.teams[(1 - s.team) as 0 | 1].filter((p) => !s.left.includes(p));

/** Accepted unless a strict majority of judges who voted rejected it. */
function decided(s: AntakshariState): boolean {
  const votes = Object.values(s.judges);
  const no = votes.filter((v) => !v).length;
  return no * 2 <= votes.length;
}

function settle(s: AntakshariState, ok: boolean, now: number): AntakshariState {
  const e = s.pending!;
  e.accepted = ok;
  s.log.push(e);
  s.pending = null;
  if (ok) {
    s.points[s.team] += 10;
    s.letter = nextLetter(e.line);
  }
  return passTurn(s, now);
}

function passTurn(s: AntakshariState, now: number): AntakshariState {
  s.turnsTaken[s.team] += 1;
  if (s.turnsTaken[0] >= s.cfg.turnsPerTeam && s.turnsTaken[1] >= s.cfg.turnsPerTeam) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  s.team = (1 - s.team) as 0 | 1;
  s.phase = 'sing';
  s.judges = {};
  s.deadline = now + s.cfg.turnSeconds * 1000;
  return s;
}
