import { z } from 'zod';
import { assertGame, type GameModule, type GameContext } from '../engine.js';
import { TRUTH_OR_DARE_PACKS, type TruthOrDarePack } from '../data/truthordare.js';
import { dealer } from '../deal.js';
import { containsProfanity } from '../moderation.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Truth or Dare — private rooms only.
 * The bottle picks whoever has had the fewest turns (ties broken randomly). They choose
 * truth or dare, get a prompt from the room's pack (plus any host-written prompts, which are
 * screened by the word filter), and mark it done or skip (limited skips). The rest of the
 * room then gives a thumbs up or down; a completed turn scores unless most people say no.
 * Nobody is ever forced: skipping and leaving are always available.
 */

const PACK_IDS = Object.keys(TRUTH_OR_DARE_PACKS) as [TruthOrDarePack, ...TruthOrDarePack[]];
const prompt = z.string().trim().min(5).max(140);

const config = z.object({
  pack: z.enum(PACK_IDS).default('mild'),
  turnsEach: z.number().int().min(1).max(5).default(2),
  skipsEach: z.number().int().min(0).max(5).default(2),
  customTruths: z.array(prompt).max(30).default([]),
  customDares: z.array(prompt).max(30).default([]),
  performSeconds: z.number().int().min(30).max(180).default(90),
  /** Another player makes up the question (or passes and the pack is used). */
  friendsAsk: z.boolean().default(true),
});
export type TruthOrDareConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('choose'), kind: z.enum(['truth', 'dare']) }),
  z.object({ type: z.literal('write'), text: prompt }),
  z.object({ type: z.literal('pack') }),
  z.object({ type: z.literal('done') }),
  z.object({ type: z.literal('skip') }),
  z.object({ type: z.literal('judge'), ok: z.boolean() }),
]);
export type TruthOrDareAction = z.infer<typeof action>;

export interface TodTurn { player: string; kind: 'truth' | 'dare' | null; prompt: string | null; /** Who is making up the question, and whether they did. */ asker?: string | null; written?: boolean; result: 'done' | 'skipped' | 'timeout' | null; judges: Record<string, boolean>; accepted: boolean | null }

export interface TruthOrDareState {
  cfg: TruthOrDareConfig;
  names: Record<string, string>;
  players: string[];
  phase: 'choose' | 'write' | 'perform' | 'judge' | 'done';
  turn: TodTurn | null;
  history: TodTurn[];
  turnsTaken: Record<string, number>;
  skipsLeft: Record<string, number>;
  usedPrompts: string[];
  scores: Record<string, number>;
  left: string[];
  /** Bots never make up questions for people. */
  bots?: string[];
  deadline: number | null;
}

const CHOOSE_SECONDS = 20;
const WRITE_SECONDS = 45;
const JUDGE_SECONDS = 12;

export const truthOrDare: GameModule<TruthOrDareState, TruthOrDareAction, TruthOrDareConfig> = {
  meta: {
    id: 'truth-or-dare',
    name: 'Truth or Dare',
    tagline: 'Spin the bottle. Moderated prompts, private rooms only.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 12,
    difficulty: 'easy',
    avgMinutes: 15,
    privateOnly: true,
    accent: 'red',
    rules: [
      'The bottle picks a player. They choose Truth or Dare.',
      'Another player makes up the question or dare, or uses one from the pack.',
      'Answer the truth or do the dare (on camera or in the same room), then tap Done.',
      'Everyone else gives a thumbs up or down. Completed turns score — dares are worth more.',
      'Don’t want to do it? Skip (you have a few). Only play with people you know: this game is private rooms only.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig(raw) {
    const c = parseWith(config, raw ?? {});
    assertGame(![...c.customTruths, ...c.customDares].some(containsProfanity), 'One of the custom prompts uses blocked words');
    return c;
  },
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 12, 'Truth or Dare needs 2–12 players');
    const s: TruthOrDareState = {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: players.map((p) => p.id),
      phase: 'choose',
      turn: null,
      history: [],
      turnsTaken: Object.fromEntries(players.map((p) => [p.id, 0])),
      skipsLeft: Object.fromEntries(players.map((p) => [p.id, cfg.skipsEach])),
      usedPrompts: [],
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      left: [],
      bots: players.filter((p) => p.bot).map((p) => p.id),
      deadline: null,
    };
    return spin(s, luck(ctx), ctx.now);
  },

  apply(state, playerId, act, ctx) {
    const s = structuredClone(state);
    const t = s.turn!;
    switch (act.type) {
      case 'choose':
        assertGame(s.phase === 'choose' && t.player === playerId, 'It’s not your turn to choose');
        return chosen(s, act.kind, luck(ctx), ctx.now);
      case 'write':
        assertGame(s.phase === 'write' && t.asker === playerId, 'It’s not your turn to ask');
        assertGame(!containsProfanity(act.text), 'Keep it friendly: that has a blocked word in it');
        t.written = true;
        return ask(s, act.text, ctx.now);
      case 'pack':
        assertGame(s.phase === 'write' && t.asker === playerId, 'It’s not your turn to ask');
        return ask(s, null, ctx.now, luck(ctx));
      case 'skip':
        assertGame(s.phase === 'perform' && t.player === playerId, 'Nothing to skip');
        assertGame((s.skipsLeft[playerId] ?? 0) > 0, 'No skips left');
        s.skipsLeft[playerId]! -= 1;
        t.result = 'skipped';
        return finishTurn(s, luck(ctx), ctx.now);
      case 'done':
        assertGame(s.phase === 'perform' && t.player === playerId, 'Only the player on the spot can tap Done');
        t.result = 'done';
        s.phase = 'judge';
        s.deadline = ctx.now + JUDGE_SECONDS * 1000;
        return s;
      case 'judge': {
        assertGame(s.phase === 'judge', 'Nothing to judge right now');
        assertGame(t.player !== playerId, 'You can’t judge your own turn');
        t.judges[playerId] = act.ok;
        const judges = s.players.filter((p) => p !== t.player && !s.left.includes(p));
        return judges.every((p) => p in t.judges) ? finishTurn(s, luck(ctx), ctx.now) : s;
      }
    }
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    const t = s.turn!;
    if (s.phase === 'choose') {
      return chosen(s, ctx.rng.pick(['truth', 'dare'] as const), luck(ctx), ctx.now);
    }
    if (s.phase === 'write') return ask(s, null, ctx.now, luck(ctx));
    if (s.phase === 'perform') t.result = 'timeout';
    return finishTurn(s, luck(ctx), ctx.now);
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
    if (s.turn?.player === playerId) {
      s.turn.result = 'skipped';
      return finishTurn(s, luck(ctx), ctx.now);
    }
    // Whoever was asking has gone: use the pack.
    if (s.phase === 'write' && s.turn?.asker === playerId) return ask(s, null, ctx.now, luck(ctx));
    if (s.phase === 'judge') {
      const judges = s.players.filter((p) => p !== s.turn!.player && !s.left.includes(p));
      if (judges.every((p) => p in s.turn!.judges)) return finishTurn(s, luck(ctx), ctx.now);
    }
    return s;
  },

  view: (s) => s,

  activePlayers(s) {
    const t = s.turn;
    if (!t) return [];
    if (s.phase === 'choose' || s.phase === 'perform') return [t.player];
    if (s.phase === 'write') return t.asker ? [t.asker] : [];
    if (s.phase === 'judge') return s.players.filter((p) => p !== t.player && !s.left.includes(p) && !(p in t.judges));
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const r = rankOutcome(s.scores, s.players.filter((p) => !s.left.includes(p)));
    return { winners: r.winners, draw: r.draw, scores: s.scores, summary: r.draw ? `Equally brave: tied on ${r.top}` : `${s.names[r.winners[0]!]} was the bravest (${r.top} points)` };
  },
};

type Choose = <T>(a: readonly T[]) => T;
/** `pick` chooses people; `fresh` chooses prompts nobody has had yet. */
interface Luck { pick: Choose; fresh: Choose }
const luck = (ctx: GameContext): Luck => ({ pick: ctx.rng.pick.bind(ctx.rng) as Choose, fresh: dealer(ctx) });

/** Truth or dare is settled: hand over to a person who can ask, or draw from the pack. */
function chosen(s: TruthOrDareState, kind: 'truth' | 'dare', rng: Luck, now: number): TruthOrDareState {
  const t = s.turn!;
  t.kind = kind;
  const people = s.players.filter((p) => p !== t.player && !s.left.includes(p) && !s.bots?.includes(p));
  if (!s.cfg.friendsAsk || !people.length) return ask(s, null, now, rng);
  // Take turns asking: whoever has asked least.
  const asked = (p: string) => s.history.filter((h) => h.asker === p).length;
  const least = Math.min(...people.map(asked));
  t.asker = rng.pick(people.filter((p) => asked(p) === least));
  s.phase = 'write';
  s.deadline = now + WRITE_SECONDS * 1000;
  return s;
}

function ask(s: TruthOrDareState, text: string | null, now: number, rng?: Luck): TruthOrDareState {
  const t = s.turn!;
  t.prompt = text ?? drawPrompt(s, t.kind!, rng!.fresh);
  s.phase = 'perform';
  s.deadline = now + s.cfg.performSeconds * 1000;
  return s;
}

function drawPrompt(s: TruthOrDareState, kind: 'truth' | 'dare', pick: <T>(a: readonly T[]) => T): string {
  const pack = TRUTH_OR_DARE_PACKS[s.cfg.pack];
  const pool = [...(kind === 'truth' ? pack.truths : pack.dares), ...(kind === 'truth' ? s.cfg.customTruths : s.cfg.customDares)];
  const fresh = pool.filter((p) => !s.usedPrompts.includes(p));
  const prompt = pick(fresh.length ? fresh : pool);
  s.usedPrompts.push(prompt);
  return prompt;
}

function spin(s: TruthOrDareState, rng: Luck, now: number): TruthOrDareState {
  const alive = s.players.filter((p) => !s.left.includes(p) && (s.turnsTaken[p] ?? 0) < s.cfg.turnsEach);
  if (!alive.length) {
    s.phase = 'done';
    s.turn = null;
    s.deadline = null;
    return s;
  }
  const fewest = Math.min(...alive.map((p) => s.turnsTaken[p]!));
  const last = s.history.at(-1)?.player;
  const pool = alive.filter((p) => s.turnsTaken[p] === fewest);
  const choice = rng.pick(pool.length > 1 ? pool.filter((p) => p !== last) : pool);
  s.turn = { player: choice, kind: null, prompt: null, result: null, judges: {}, accepted: null };
  s.phase = 'choose';
  s.deadline = now + CHOOSE_SECONDS * 1000;
  return s;
}

function finishTurn(s: TruthOrDareState, rng: Luck, now: number): TruthOrDareState {
  const t = s.turn!;
  if (t.result === 'done') {
    const votes = Object.values(t.judges);
    const no = votes.filter((v) => !v).length;
    // Accepted unless a strict majority of judges said no (no votes = accepted).
    t.accepted = no * 2 <= votes.length;
    if (t.accepted) s.scores[t.player] = (s.scores[t.player] ?? 0) + (t.kind === 'dare' ? 2 : 1);
  } else t.accepted = false;
  s.turnsTaken[t.player] = (s.turnsTaken[t.player] ?? 0) + 1;
  s.history.push(t);
  return spin(s, rng, now);
}
