import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { dealer } from '../deal.js';
import { WHISPER_STARTERS } from '../data/packs.js';
import { containsProfanity, maskProfanity } from '../moderation.js';
import { parseWith } from './util.js';
import { rankOutcome } from './turns.js';

/**
 * Chinese Whispers (Telephone), played as N parallel chains so nobody waits.
 * Step 0: every player writes an opening message (or gets a silly starter).
 * Step k: player i receives chain (i - k mod N). They see ONLY that chain's latest message,
 * and only during a short "peek" window; then they rewrite it from memory.
 * After N steps every chain has passed through everyone. Chains are revealed side by side
 * and players vote for the funniest line (not their own).
 */

const config = z.object({
  peekSeconds: z.number().int().min(3).max(15).default(5),
  writeSeconds: z.number().int().min(15).max(90).default(25),
  voteSeconds: z.number().int().min(10).max(90).default(20),
});
export type WhispersConfig = z.infer<typeof config>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('write'), text: z.string().trim().min(1).max(140) }),
  z.object({ type: z.literal('vote'), chain: z.number().int().min(0).max(15), step: z.number().int().min(0).max(15) }),
]);
export type WhispersAction = z.infer<typeof action>;

export interface WhisperLine { author: string; text: string; auto: boolean }

export interface WhispersState {
  cfg: WhispersConfig;
  names: Record<string, string>;
  players: string[];
  phase: 'write-first' | 'peek' | 'write' | 'reveal' | 'done';
  step: number;
  chains: WhisperLine[][];
  submitted: string[];
  votes: Record<string, { chain: number; step: number }>;
  left: string[];
  deadline: number | null;
}

/** Which chain player at seat i holds at step k. */
export const chainFor = (n: number, seat: number, step: number) => (((seat - step) % n) + n) % n;

export const chineseWhispers: GameModule<WhispersState, WhispersAction, WhispersConfig> = {
  meta: {
    id: 'chinese-whispers',
    name: 'Chinese Whispers',
    tagline: 'Pass it on — and watch the message mutate.',
    category: 'party',
    minPlayers: 3,
    maxPlayers: 12,
    difficulty: 'easy',
    avgMinutes: 8,
    accent: 'purple',
    rules: [
      'Everyone writes an opening message (or gets a silly one).',
      'Messages pass around the circle. You only see the message handed to you — and only for a few seconds.',
      'Rewrite it from memory before the timer runs out, then pass it on.',
      'At the end, see how every message changed and vote for the funniest line.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 3 && players.length <= 12, 'Chinese Whispers needs 3–12 players');
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      players: order,
      phase: 'write-first',
      step: 0,
      chains: order.map(() => []),
      submitted: [],
      votes: {},
      left: [],
      deadline: ctx.now + cfg.writeSeconds * 1000,
    };
  },

  apply(state, playerId, act, ctx) {
    const s = structuredClone(state);
    const seat = s.players.indexOf(playerId);
    assertGame(seat >= 0 && !s.left.includes(playerId), 'You’re not in this game');
    if (act.type === 'write') {
      assertGame(s.phase === 'write-first' || s.phase === 'write', s.phase === 'peek' ? 'Memorise it first — writing opens in a moment' : 'Not time to write');
      assertGame(!s.submitted.includes(playerId), 'You already passed it on');
      assertGame(!containsProfanity(act.text), 'Keep it friendly — try different words');
      const chain = chainFor(s.players.length, seat, s.step);
      s.chains[chain]!.push({ author: playerId, text: maskProfanity(act.text), auto: false });
      s.submitted.push(playerId);
      return everyoneSubmitted(s) ? advance(s, dealer(ctx), ctx.now) : s;
    }
    assertGame(s.phase === 'reveal', 'Voting opens when the chains are revealed');
    const line = s.chains[act.chain]?.[act.step];
    assertGame(line, 'That line doesn’t exist');
    assertGame(line.author !== playerId, 'You can’t vote for your own line');
    s.votes[playerId] = { chain: act.chain, step: act.step };
    const voters = s.players.filter((p) => !s.left.includes(p));
    if (voters.every((p) => s.votes[p])) {
      s.phase = 'done';
      s.deadline = null;
    }
    return s;
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'peek') {
      s.phase = 'write';
      s.deadline = ctx.now + s.cfg.writeSeconds * 1000;
      return s;
    }
    if (s.phase === 'reveal') {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    return advance(s, dealer(ctx), ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.players.length - s.left.length < 2) {
      s.phase = s.chains.every((c) => c.length > 0) ? 'reveal' : 'done';
      s.deadline = s.phase === 'reveal' ? ctx.now + readingMs(s) : null;
      return s;
    }
    if ((s.phase === 'write' || s.phase === 'write-first') && everyoneSubmitted(s)) return advance(s, dealer(ctx), ctx.now);
    return s;
  },

  view(s, viewer) {
    if (s.phase === 'reveal' || s.phase === 'done') return { ...s, mine: null };
    const seat = viewer ? s.players.indexOf(viewer) : -1;
    // Nobody sees the chains in progress. During the peek, each player gets just their incoming line.
    const incoming = seat >= 0 && s.phase === 'peek' ? s.chains[chainFor(s.players.length, seat, s.step)]?.at(-1)?.text ?? null : null;
    return { ...s, chains: s.chains.map((c) => c.length), votes: {}, incoming };
  },

  activePlayers(s) {
    if (s.phase === 'write' || s.phase === 'write-first') return s.players.filter((p) => !s.left.includes(p) && !s.submitted.includes(p));
    if (s.phase === 'reveal') return s.players.filter((p) => !s.left.includes(p) && !s.votes[p]);
    return [];
  },

  outcome(s) {
    if (s.phase !== 'done') return null;
    const scores: Record<string, number> = Object.fromEntries(s.players.map((p) => [p, 0]));
    for (const v of Object.values(s.votes)) {
      const line = s.chains[v.chain]?.[v.step];
      if (line) scores[line.author] = (scores[line.author] ?? 0) + 1;
    }
    const r = rankOutcome(scores, s.players.filter((p) => !s.left.includes(p)));
    return { winners: r.winners, draw: r.draw, scores, summary: r.draw ? `Funniest lines tied on ${r.top} ${r.top === 1 ? 'vote' : 'votes'}` : `${s.names[r.winners[0]!]} wrote the funniest line` };
  },
};

/** Bigger tables have more lines to read before voting. */
const readingMs = (s: WhispersState) => (s.cfg.voteSeconds + Math.max(0, s.players.length - 3) * 4) * 1000;
const everyoneSubmitted = (s: WhispersState) => s.players.filter((p) => !s.left.includes(p)).every((p) => s.submitted.includes(p));

function advance(s: WhispersState, pick: <T>(a: readonly T[]) => T, now: number): WhispersState {
  // Fill in anyone who didn't write: an empty start gets a starter; later steps pass it on unchanged.
  const n = s.players.length;
  s.players.forEach((p, seat) => {
    if (s.submitted.includes(p)) return;
    const chain = s.chains[chainFor(n, seat, s.step)]!;
    const prev = chain.at(-1)?.text;
    chain.push({ author: p, text: prev ?? pick(WHISPER_STARTERS), auto: true });
  });
  s.submitted = [];
  s.step += 1;
  if (s.step >= n) {
    s.phase = 'reveal';
    s.deadline = now + readingMs(s);
    return s;
  }
  s.phase = 'peek';
  s.deadline = now + s.cfg.peekSeconds * 1000;
  return s;
}
