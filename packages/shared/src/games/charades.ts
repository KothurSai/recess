import { z } from 'zod';
import { assertGame, normalizeText, type GameModule, type PlayerRef } from '../engine.js';
import { hasClues } from '../data/bots.js';
import { dealer } from '../deal.js';
import { CHARADES_PACKS, CHARADES_PACK_IDS, CHARADES_TOKENS, type CharadesPack } from '../data/charades.js';
import { parseWith } from './util.js';

/**
 * Dumb Charades.
 *
 * Turn flow per actor:  ready (actor taps "I'm ready", or auto after 15s)
 *                     → acting (actor sees the secret prompt; guessers type guesses)
 *                     → reveal (prompt shown to all for a few seconds)
 * Modes:
 *   teams – players split into two teams; only the actor's teammates may guess.
 *           Correct guess: team +2 (+1 bonus if solved in the first half of the clock).
 *   solo  – everyone except the actor guesses. First correct guesser +2 to +10 (faster is
 *           worth more, so two players don't always tie), actor +3.
 * Acting works on a video call / in the same room, or fully online with the emoji clue board:
 * actors may only send tokens from a fixed vocabulary of emoji and gestures (no letters).
 */

const config = z.object({
  pack: z.enum(['mixed', ...CHARADES_PACK_IDS] as [string, ...string[]]).default('mixed'),
  mode: z.enum(['auto', 'teams', 'solo']).default('auto'),
  turnsPerPlayer: z.number().int().min(1).max(3).default(1),
  turnSeconds: z.number().int().min(30).max(180).default(75),
  skipsPerTurn: z.number().int().min(0).max(3).default(1),
});
export type CharadesConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('guess'), text: z.string().min(1).max(60) }),
  z.object({ type: z.literal('clue'), tokens: z.array(z.string().max(16)).min(1).max(8) }),
  z.object({ type: z.literal('skip') }),
  z.object({ type: z.literal('give-up') }),
]);
export type CharadesAction = z.infer<typeof action>;

export interface CharadesTurn {
  actor: string;
  prompt: string;
  pack: string;
  guesses: { player: string; text: string; correct: boolean; at: number }[];
  clues: string[][];
  skipsLeft: number;
  solvedBy: string | null;
  startedAt: number | null;
}

export interface CharadesState {
  cfg: CharadesConfig;
  names: Record<string, string>;
  mode: 'teams' | 'solo';
  teams: [string[], string[]] | null;
  queue: string[];
  turnIndex: number;
  phase: 'ready' | 'acting' | 'reveal' | 'done';
  turn: CharadesTurn | null;
  history: { actor: string; prompt: string; solvedBy: string | null; seconds: number | null }[];
  points: Record<string, number>;
  teamPoints: [number, number];
  used: string[];
  /** Seats played by RECESS: they only act out prompts they have clues for. */
  bots?: string[];
  /** Players who left mid-game. */
  left: string[];
  deadline: number | null;
}

const READY_MS = 15000;
const REVEAL_MS = 4500;

export function guessMatches(guess: string, prompt: string): boolean {
  const strip = (s: string) => normalizeText(s).replace(/^(the|a|an) /, '').replace(/ /g, '');
  return strip(guess).length > 0 && strip(guess) === strip(prompt);
}

/** Shape hint shown to guessers: "_ _ _ _   _ _ _" (word count and lengths). */
export function promptShape(prompt: string): number[] {
  return prompt.split(/\s+/).filter(Boolean).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length);
}

export const dumbCharades: GameModule<CharadesState, CharadesAction, CharadesConfig> = {
  meta: {
    id: 'dumb-charades',
    name: 'Dumb Charades',
    tagline: 'No talking. Act it out — on camera or with the emoji clue board.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 12,
    teams: true,
    difficulty: 'medium',
    avgMinutes: 10,
    accent: 'purple',
    rules: [
      'Each turn one player becomes the actor and secretly gets a movie, animal, action or thing.',
      'Act it out without speaking — on a video call, in the same room, or using the emoji clue board.',
      'Guessers type their guesses. Spelling and capitals do not matter.',
      'Teams mode: only your teammates guess, and quick solves earn a bonus. Solo mode: the first correct guesser and the actor both score, and faster guesses score more.',
      'Actors get a limited number of skips per turn.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 12, 'Dumb Charades needs 2–12 players');
    const mode = cfg.mode === 'auto' ? (players.length >= 4 ? 'teams' : 'solo') : cfg.mode;
    assertGame(mode === 'solo' || players.length >= 4, 'Teams mode needs at least 4 players');
    const teams = mode === 'teams' ? splitTeams(players, ctx.rng.shuffle.bind(ctx.rng)) : null;
    // Alternate actors between teams so both sides act equally often.
    let order: string[];
    if (teams) {
      order = [];
      const n = Math.max(teams[0].length, teams[1].length);
      for (let i = 0; i < n; i++) for (const t of teams) if (t[i]) order.push(t[i]!);
    } else order = ctx.rng.shuffle(players).map((p) => p.id);
    const queue = Array.from({ length: cfg.turnsPerPlayer }, () => order).flat();
    const s: CharadesState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      mode,
      teams,
      queue,
      turnIndex: 0,
      phase: 'ready',
      turn: null,
      history: [],
      points: Object.fromEntries(players.map((p) => [p.id, 0])),
      teamPoints: [0, 0],
      used: [],
      bots: players.filter((p) => p.bot).map((p) => p.id),
      left: [],
      deadline: null,
    };
    return beginTurn(s, dealer(ctx), ctx.now);
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase !== 'done', 'The game is over');
    const s = structuredClone(state);
    const turn = s.turn!;
    const isActor = turn.actor === playerId;
    switch (act.type) {
      case 'start':
        assertGame(s.phase === 'ready' && isActor, 'Only the actor can start the turn');
        return startActing(s, ctx.now);
      case 'clue': {
        assertGame(s.phase === 'acting' && isActor, 'Only the actor can send clues');
        assertGame(act.tokens.every((t) => CHARADES_TOKENS.has(t)), 'Clues can only use the emoji and gesture board');
        assertGame(turn.clues.length < 40, 'That is a lot of clues — keep acting!');
        turn.clues.push(act.tokens);
        return s;
      }
      case 'skip': {
        assertGame(s.phase === 'acting' && isActor, 'Only the actor can skip');
        assertGame(turn.skipsLeft > 0, 'No skips left this turn');
        turn.skipsLeft -= 1;
        const next = drawPrompt(s, dealer(ctx));
        turn.prompt = next.prompt;
        turn.pack = next.pack;
        turn.clues = [];
        turn.guesses = [];
        return s;
      }
      case 'give-up':
        assertGame(s.phase === 'acting' && isActor, 'Only the actor can give up');
        return endTurn(s, null, ctx.now);
      case 'guess': {
        assertGame(s.phase === 'acting', 'Wait for the actor to start');
        assertGame(!isActor, 'Actors can’t guess their own prompt!');
        assertGame(canGuess(s, playerId), 'Only the actor’s teammates can guess this one');
        const recent = turn.guesses.filter((g) => g.player === playerId && ctx.now - g.at < 800);
        assertGame(recent.length === 0, 'Slow down a little!');
        const correct = guessMatches(act.text, turn.prompt);
        turn.guesses.push({ player: playerId, text: act.text.trim().slice(0, 60), correct, at: ctx.now });
        if (turn.guesses.length > 200) turn.guesses.splice(0, turn.guesses.length - 200);
        return correct ? endTurn(s, playerId, ctx.now) : s;
      }
    }
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'ready') return startActing(s, ctx.now);
    if (s.phase === 'acting') return endTurn(s, null, ctx.now);
    if (s.phase === 'reveal') {
      s.turnIndex += 1;
      return beginTurn(s, dealer(ctx), ctx.now);
    }
    return s;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done') return state;
    const s = structuredClone(state);
    // Drop all of their future turns.
    const before = s.queue.slice(0, s.turnIndex + 1);
    const after = s.queue.slice(s.turnIndex + 1).filter((p) => p !== playerId);
    s.queue = [...before, ...after];
    if (s.teams) s.teams = [s.teams[0].filter((p) => p !== playerId), s.teams[1].filter((p) => p !== playerId)];
    if (!s.left.includes(playerId)) s.left.push(playerId);
    const remaining = Object.keys(s.names).length - s.left.length;
    const teamEmpty = s.teams ? s.teams[0].length === 0 || s.teams[1].length === 0 : false;
    if (remaining < 2 || teamEmpty) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    if (s.turn?.actor === playerId && s.phase !== 'reveal') return endTurn(s, null, ctx.now);
    return s;
  },

  view(s, viewer) {
    const t = s.turn;
    if (!t) return s;
    const secret = (s.phase === 'ready' || s.phase === 'acting') && viewer !== t.actor;
    return {
      ...s,
      turn: {
        ...t,
        prompt: secret ? null : t.prompt,
        shape: promptShape(t.prompt),
        packLabel: (CHARADES_PACKS as Record<string, { label: string }>)[t.pack]?.label ?? t.pack,
      },
    };
  },

  activePlayers(s) {
    if (!s.turn) return [];
    if (s.phase === 'ready') return [s.turn.actor];
    if (s.phase === 'acting') return [s.turn.actor];
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const scores = s.points;
    if (s.teams) {
      const [a, b] = s.teamPoints;
      const stats = Object.fromEntries(Object.keys(s.names).map((p) => [p, { solves: s.history.filter((h) => h.solvedBy === p).length }]));
      if (a === b) return { winners: [], draw: true, scores, summary: `Teams tied ${a}–${b}`, stats };
      const w = a > b ? 0 : 1;
      return { winners: s.teams[w], draw: false, scores, summary: `Team ${w === 0 ? 'Chalk' : 'Duster'} wins ${Math.max(a, b)}–${Math.min(a, b)}`, stats };
    }
    const ids = Object.keys(scores);
    const top = Math.max(...ids.map((p) => scores[p]!));
    const winners = ids.filter((p) => scores[p] === top);
    if (winners.length !== 1) return { winners: [], draw: true, scores, summary: `Tie at ${top} points` };
    return { winners, draw: false, scores, summary: `${s.names[winners[0]!]} wins with ${top} points` };
  },
};

function splitTeams(players: PlayerRef[], shuffle: (p: PlayerRef[]) => PlayerRef[]): [string[], string[]] {
  const t0 = players.filter((p) => p.team === 0).map((p) => p.id);
  const t1 = players.filter((p) => p.team === 1).map((p) => p.id);
  if (t0.length >= 2 && t1.length >= 2 && t0.length + t1.length === players.length) return [t0, t1];
  const order = shuffle(players);
  return [order.filter((_, i) => i % 2 === 0).map((p) => p.id), order.filter((_, i) => i % 2 === 1).map((p) => p.id)];
}

function teamOf(s: CharadesState, p: string): 0 | 1 | -1 {
  if (!s.teams) return -1;
  return s.teams[0].includes(p) ? 0 : s.teams[1].includes(p) ? 1 : -1;
}

function canGuess(s: CharadesState, p: string): boolean {
  const t = s.turn;
  if (!t || p === t.actor || !(p in s.names) || s.left.includes(p)) return false;
  if (s.teams) {
    const pt = teamOf(s, p);
    return pt !== -1 && pt === teamOf(s, t.actor);
  }
  return true;
}

function drawPrompt(s: CharadesState, pick: <T>(a: readonly T[]) => T): { prompt: string; pack: string } {
  const packId = (s.cfg.pack === 'mixed' ? pick(CHARADES_PACK_IDS) : s.cfg.pack) as CharadesPack;
  const pack = CHARADES_PACKS[packId].prompts as readonly string[];
  const all = s.bots?.includes(s.queue[s.turnIndex]!) ? pack.filter(hasClues) : pack;
  const fresh = all.filter((p) => !s.used.includes(p));
  const prompt = pick(fresh.length ? fresh : all);
  s.used.push(prompt);
  return { prompt, pack: packId };
}

function beginTurn(s: CharadesState, pick: <T>(a: readonly T[]) => T, now: number): CharadesState {
  // Skip actors who left.
  while (s.turnIndex < s.queue.length && s.left.includes(s.queue[s.turnIndex]!)) s.turnIndex++;
  if (s.turnIndex >= s.queue.length) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  const { prompt, pack } = drawPrompt(s, pick);
  s.turn = { actor: s.queue[s.turnIndex]!, prompt, pack, guesses: [], clues: [], skipsLeft: s.cfg.skipsPerTurn, solvedBy: null, startedAt: null };
  s.phase = 'ready';
  s.deadline = now + READY_MS;
  return s;
}

function startActing(s: CharadesState, now: number): CharadesState {
  s.phase = 'acting';
  s.turn!.startedAt = now;
  s.deadline = now + s.cfg.turnSeconds * 1000;
  return s;
}

function endTurn(s: CharadesState, solver: string | null, now: number): CharadesState {
  const t = s.turn!;
  t.solvedBy = solver;
  const seconds = solver && t.startedAt ? Math.round((now - t.startedAt) / 1000) : null;
  if (solver) {
    const quick = seconds !== null && seconds * 2 <= s.cfg.turnSeconds;
    if (s.teams) {
      const team = teamOf(s, t.actor);
      if (team !== -1) s.teamPoints[team] += quick ? 3 : 2;
      s.points[solver] = (s.points[solver] ?? 0) + 2;
      s.points[t.actor] = (s.points[t.actor] ?? 0) + (quick ? 1 : 0);
    } else {
      const left = Math.max(0, 1 - (now - (t.startedAt ?? now)) / (s.cfg.turnSeconds * 1000));
      s.points[solver] = (s.points[solver] ?? 0) + 2 + Math.round(left * 8);
      s.points[t.actor] = (s.points[t.actor] ?? 0) + 3;
    }
  }
  s.history.push({ actor: t.actor, prompt: t.prompt, solvedBy: solver, seconds });
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}
