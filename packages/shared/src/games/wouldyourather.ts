import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { WYR_PACKS, type WyrPack } from '../data/wyr.js';
import { deal } from '../deal.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Would You Rather, made competitive: everyone secretly picks A or B *and* predicts
 * which side the majority will choose. Correct predictions score. Votes stay hidden
 * until everyone has answered or the timer runs out.
 */

const PACK_IDS = Object.keys(WYR_PACKS) as [WyrPack, ...WyrPack[]];
const option = z.string().trim().min(2).max(80);

const config = z.object({
  pack: z.enum(['mixed', 'custom', ...PACK_IDS]).default('mixed'),
  rounds: z.number().int().min(3).max(15).default(6),
  voteSeconds: z.number().int().min(10).max(90).default(25),
  /** Host-written prompts, used when pack = custom (and mixed in otherwise). */
  custom: z.array(z.tuple([option, option])).max(20).default([]),
});
export type WyrConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('vote'), choice: z.enum(['a', 'b']), predict: z.enum(['a', 'b']) });
export type WyrAction = z.infer<typeof action>;

export interface WyrRound {
  a: string;
  b: string;
  votes: Record<string, { choice: 'a' | 'b'; predict: 'a' | 'b' }>;
  majority: 'a' | 'b' | 'tie' | null;
}

export interface WyrState {
  cfg: WyrConfig;
  names: Record<string, string>;
  players: string[];
  phase: 'voting' | 'reveal' | 'done';
  round: number;
  rounds: WyrRound[];
  scores: Record<string, number>;
  left: string[];
  deadline: number | null;
}

const REVEAL_MS = 6000;

export const wouldYouRather: GameModule<WyrState, WyrAction, WyrConfig> = {
  meta: {
    id: 'would-you-rather',
    name: 'Would You Rather',
    tagline: 'Impossible choices, instant debates.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 20,
    difficulty: 'easy',
    avgMinutes: 5,
    accent: 'yellow',
    rules: [
      'Each round shows two choices. Pick the one you’d rather do.',
      'Also predict which option most of the group will pick.',
      'With just two of you, predict what the other person will pick.',
      'Votes are secret until everyone has answered. Correct predictions score a point.',
      'Hosts can write their own questions in the room settings.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => {
    const c = parseWith(config, raw ?? {});
    assertGame(c.pack !== 'custom' || c.custom.length >= 3, 'Add at least 3 custom questions');
    return c;
  },
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 20, 'Would You Rather needs 2–20 players');
    const pool: [string, string][] =
      cfg.pack === 'custom'
        ? cfg.custom
        : [...(cfg.pack === 'mixed' ? PACK_IDS.flatMap((p) => promptsOf(p)) : promptsOf(cfg.pack)), ...cfg.custom];
    const chosen = deal(ctx, pool, cfg.rounds, (q) => q.join('|'));
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: players.map((p) => p.id),
      phase: 'voting',
      round: 0,
      rounds: chosen.map(([a, b]) => ({ a, b, votes: {}, majority: null })),
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
      left: [],
      deadline: ctx.now + cfg.voteSeconds * 1000,
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase === 'voting', 'Voting is closed for this round');
    assertGame(!state.left.includes(playerId), 'You left this game');
    const s = structuredClone(state);
    const r = s.rounds[s.round]!;
    assertGame(!r.votes[playerId], 'You already voted');
    r.votes[playerId] = { choice: act.choice, predict: act.predict };
    return everyoneVoted(s) ? reveal(s, ctx.now) : s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'voting') return reveal(s, ctx.now);
    s.round += 1;
    if (s.round >= s.rounds.length) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    s.phase = 'voting';
    s.deadline = ctx.now + s.cfg.voteSeconds * 1000;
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
    return s.phase === 'voting' && everyoneVoted(s) ? reveal(s, ctx.now) : s;
  },

  view(s, viewer) {
    if (s.phase !== 'voting') return s;
    const rounds = s.rounds.map((r, i) =>
      i !== s.round ? r : { ...r, votes: viewer && r.votes[viewer] ? { [viewer]: r.votes[viewer] } : {}, voted: Object.keys(r.votes) },
    );
    return { ...s, rounds };
  },

  activePlayers: (s) => (s.phase === 'voting' ? s.players.filter((p) => !s.left.includes(p) && !s.rounds[s.round]!.votes[p]) : []),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const r = rankOutcome(s.scores, s.players.filter((p) => !s.left.includes(p)));
    return { winners: r.winners, draw: r.draw, scores: s.scores, summary: r.draw ? `Mind-readers tied on ${r.top}` : `${s.names[r.winners[0]!]} read the room best (${r.top})` };
  },
};

const promptsOf = (p: WyrPack): [string, string][] => (WYR_PACKS[p].prompts as readonly (readonly [string, string])[]).map(([a, b]) => [a, b]);

const everyoneVoted = (s: WyrState) => s.players.filter((p) => !s.left.includes(p)).every((p) => s.rounds[s.round]!.votes[p]);

function reveal(s: WyrState, now: number): WyrState {
  const r = s.rounds[s.round]!;
  const votes = Object.values(r.votes);
  const a = votes.filter((v) => v.choice === 'a').length;
  const b = votes.length - a;
  r.majority = a === b ? 'tie' : a > b ? 'a' : 'b';
  const pair = Object.entries(r.votes);
  if (s.players.length - s.left.length === 2 && pair.length === 2) {
    // With two players there's no majority: predict what the other person will choose.
    for (const [p, v] of pair) if (v.predict === pair.find(([q]) => q !== p)![1].choice) s.scores[p] = (s.scores[p] ?? 0) + 1;
  } else for (const [p, v] of Object.entries(r.votes)) if (r.majority !== 'tie' && v.predict === r.majority) s.scores[p] = (s.scores[p] ?? 0) + 1;
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}
