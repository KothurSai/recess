import { z } from 'zod';
import { assertGame, normalizeText, type GameModule } from '../engine.js';
import { TWENTY_Q_SECRETS } from '../data/packs.js';
import { deal } from '../deal.js';
import { parseWith } from './util.js';
import { later, nextActive, rankOutcome } from './turns.js';

/**
 * 20 Questions. Each round one player is the answerer and thinks of a person, place,
 * animal or thing (or lets RECESS pick). Guessers take turns asking yes/no questions or
 * making a guess; every question or wrong guess uses one of the 20. The answerer replies.
 * Exact guesses are auto-accepted; the answerer can also accept a close guess.
 */

type Kind = keyof typeof TWENTY_Q_SECRETS;
const KINDS = Object.keys(TWENTY_Q_SECRETS) as [Kind, ...Kind[]];

const config = z.object({
  questions: z.number().int().min(10).max(30).default(20),
  turnSeconds: z.number().int().min(15).max(120).default(45),
});
export type TwentyQConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('secret'), secret: z.string().trim().min(2).max(40), kind: z.enum(KINDS) }),
  z.object({ type: z.literal('random') }),
  z.object({ type: z.literal('ask'), text: z.string().trim().min(3).max(120) }),
  z.object({ type: z.literal('guess'), text: z.string().trim().min(1).max(60) }),
  /** Agree to give up (or suggest it), or say no and carry on. */
  z.object({ type: z.literal('give-up'), agree: z.boolean() }),
  z.object({ type: z.literal('answer'), answer: z.enum(['yes', 'no', 'sometimes', 'unknown', 'correct', 'wrong']) }),
]);
export type TwentyQAction = z.infer<typeof action>;

export interface TwentyQEntry { player: string; kind: 'question' | 'guess'; text: string; answer: string | null }

export interface TwentyQState {
  cfg: TwentyQConfig;
  names: Record<string, string>;
  players: string[];
  phase: 'secret' | 'asking' | 'answering' | 'reveal' | 'done';
  round: number;
  answerer: string;
  secret: string;
  kind: Kind | null;
  turn: number;
  log: TwentyQEntry[];
  used: number;
  solvedBy: string | null;
  /** Guessers who want to give up; null when nobody has suggested it. */
  giveUp?: string[] | null;
  /** Questions used when the last suggestion was turned down: it can come up again after the next one. */
  keptGoingAt?: number | null;
  gaveUp?: boolean;
  scores: Record<string, number>;
  left: string[];
  deadline: number | null;
}

const REVEAL_MS = 4000;

const strip = (s: string) => normalizeText(s).replace(/^(a|an|the) /, '');

export const twentyQuestions: GameModule<TwentyQState, TwentyQAction, TwentyQConfig> = {
  meta: {
    id: 'twenty-questions',
    name: '20 Questions',
    tagline: 'Yes or no only. Twenty tries.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 8,
    difficulty: 'medium',
    avgMinutes: 10,
    accent: 'blue',
    rules: [
      'Each round, one player secretly picks a person, place, animal or thing.',
      'Everyone else takes turns asking yes-or-no questions, or making a guess.',
      'Every question and every wrong guess uses one of the 20.',
      'Solve it early to score big. If nobody gets it, the answerer scores.',
      'Stuck? The guessers can give up if they all agree.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 8, '20 Questions needs 2–8 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    return startRound(
      {
        cfg,
        names: Object.fromEntries(players.map((p) => [p.id, p.name])),
        players: order,
        phase: 'secret',
        round: 0,
        answerer: order[0]!,
        secret: '',
        kind: null,
        turn: 0,
        log: [],
        used: 0,
        solvedBy: null,
        scores: Object.fromEntries(order.map((p) => [p, 0])),
        left: [],
        deadline: null,
      },
      ctx.now,
    );
  },

  apply(state, playerId, act, ctx) {
    const s = structuredClone(state);
    switch (act.type) {
      case 'secret':
      case 'random':
        assertGame(s.phase === 'secret' && s.answerer === playerId, 'You’re not the answerer this round');
        if (act.type === 'random') return pickRandom(s, (all) => deal(ctx, all, 1, (x) => x.secret)[0]!, ctx.now);
        s.secret = act.secret;
        s.kind = act.kind;
        return beginAsking(s, ctx.now);
      case 'ask':
      case 'guess': {
        assertGame(s.phase === 'asking', s.phase === 'answering' ? 'Waiting for the answer' : 'Not time to ask yet');
        assertGame(s.players[s.turn] === playerId, "It's not your turn to ask");
        s.log.push({ player: playerId, kind: act.type === 'ask' ? 'question' : 'guess', text: act.text, answer: null });
        s.used += 1;
        if (act.type === 'guess' && strip(act.text) === strip(s.secret)) {
          s.log[s.log.length - 1]!.answer = 'correct';
          return solved(s, playerId, ctx.now);
        }
        s.phase = 'answering';
        s.deadline = later(ctx.now, s.cfg.turnSeconds);
        return s;
      }
      case 'answer': {
        assertGame(s.phase === 'answering' && s.answerer === playerId, 'Only the answerer can reply now');
        const entry = s.log[s.log.length - 1]!;
        const isGuess = entry.kind === 'guess';
        assertGame(isGuess ? ['correct', 'wrong'].includes(act.answer) : !['correct', 'wrong'].includes(act.answer), isGuess ? 'Mark the guess correct or wrong' : 'Answer yes, no, sometimes or don’t know');
        entry.answer = act.answer;
        if (act.answer === 'correct') return solved(s, entry.player, ctx.now);
        return afterAnswer(s, ctx.now);
      }
      case 'give-up': {
        assertGame(s.phase === 'asking' || s.phase === 'answering', 'There’s nothing to give up yet');
        assertGame(guessers(s).includes(playerId), 'Only the people guessing can give up');
        if (!act.agree) {
          assertGame(s.giveUp?.length, 'Nobody is giving up');
          s.giveUp = null;
          s.keptGoingAt = s.used;
          return s;
        }
        assertGame(s.giveUp?.length || s.keptGoingAt !== s.used, 'You just decided to keep going. Try another question first');
        if (!s.giveUp?.includes(playerId)) s.giveUp = [...(s.giveUp ?? []), playerId];
        return everyoneGaveUp(s) ? unsolved(s, ctx.now, true) : s;
      }
    }
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    switch (s.phase) {
      case 'secret':
        return pickRandom(s, (all) => deal(ctx, all, 1, (x) => x.secret)[0]!, ctx.now);
      case 'asking':
        // Running out of time wastes the question, so an idle table still reaches the end.
        s.log.push({ player: s.players[s.turn]!, kind: 'question', text: '(ran out of time)', answer: null });
        s.used += 1;
        return afterAnswer(s, ctx.now);
      case 'answering': {
        const entry = s.log[s.log.length - 1]!;
        entry.answer = entry.kind === 'guess' ? 'wrong' : 'unknown';
        return afterAnswer(s, ctx.now);
      }
      case 'reveal':
        s.round += 1;
        return startRound(s, ctx.now);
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
    if (s.answerer === playerId && s.phase !== 'reveal') return endRound(s, ctx.now);
    if (s.giveUp) {
      s.giveUp = s.giveUp.filter((p) => p !== playerId);
      if (!s.giveUp.length) s.giveUp = null;
      else if (everyoneGaveUp(s)) return unsolved(s, ctx.now, true);
    }
    if (s.phase === 'asking' && s.players[s.turn] === playerId) {
      s.turn = nextActive(s.players, s.turn, (p) => p === s.answerer || s.left.includes(p));
      s.deadline = later(ctx.now, s.cfg.turnSeconds);
    }
    return s;
  },

  view(s, viewer) {
    const hide = (s.phase === 'secret' || s.phase === 'asking' || s.phase === 'answering') && viewer !== s.answerer;
    return hide ? { ...s, secret: null } : s;
  },

  activePlayers(s) {
    if (s.phase === 'secret' || s.phase === 'answering') return [s.answerer];
    if (s.phase === 'asking') return [s.players[s.turn]!];
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const r = rankOutcome(s.scores, s.players.filter((p) => !s.left.includes(p)));
    return { winners: r.winners, draw: r.draw, scores: s.scores, summary: r.draw ? `Tie at ${r.top} points` : `${s.names[r.winners[0]!]} wins with ${r.top} points` };
  },
};

function startRound(s: TwentyQState, now: number): TwentyQState {
  while (s.round < s.players.length && s.left.includes(s.players[s.round]!)) s.round++;
  if (s.round >= s.players.length) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  s.answerer = s.players[s.round]!;
  s.secret = '';
  s.kind = null;
  s.log = [];
  s.used = 0;
  s.solvedBy = null;
  s.giveUp = null;
  s.keptGoingAt = null;
  s.gaveUp = false;
  s.phase = 'secret';
  s.deadline = now + 45_000;
  return s;
}

const ALL_SECRETS = KINDS.flatMap((kind) => TWENTY_Q_SECRETS[kind].map((secret) => ({ kind, secret })));
function pickRandom(s: TwentyQState, pick: (a: typeof ALL_SECRETS) => { kind: Kind; secret: string }, now: number): TwentyQState {
  Object.assign(s, pick(ALL_SECRETS));
  return beginAsking(s, now);
}

function beginAsking(s: TwentyQState, now: number): TwentyQState {
  s.phase = 'asking';
  s.turn = nextActive(s.players, s.players.indexOf(s.answerer), (p) => p === s.answerer || s.left.includes(p));
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

function afterAnswer(s: TwentyQState, now: number): TwentyQState {
  if (s.used >= s.cfg.questions) return unsolved(s, now, false);
  s.phase = 'asking';
  s.turn = nextActive(s.players, s.turn, (p) => p === s.answerer || s.left.includes(p));
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

const guessers = (s: TwentyQState) => s.players.filter((p) => p !== s.answerer && !s.left.includes(p));
const everyoneGaveUp = (s: TwentyQState) => guessers(s).every((p) => s.giveUp?.includes(p));

/** Out of questions, or out of ideas: the answerer scores either way. */
function unsolved(s: TwentyQState, now: number, gaveUp: boolean): TwentyQState {
  s.gaveUp = gaveUp;
  s.scores[s.answerer] = (s.scores[s.answerer] ?? 0) + 10;
  return endRound(s, now);
}

function solved(s: TwentyQState, by: string, now: number): TwentyQState {
  s.solvedBy = by;
  s.scores[by] = (s.scores[by] ?? 0) + 5 + (s.cfg.questions - s.used);
  // The answerer earns a little for making it last.
  s.scores[s.answerer] = (s.scores[s.answerer] ?? 0) + Math.floor(s.used / 4);
  return endRound(s, now);
}

function endRound(s: TwentyQState, now: number): TwentyQState {
  s.giveUp = null;
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}
