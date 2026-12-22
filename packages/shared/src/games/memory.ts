import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { MEMORY_SYMBOLS } from '../data/packs.js';
import { parseWith } from './util.js';
import { later, nextActive, rankOutcome } from './turns.js';

/**
 * Memory Cards (Concentration). Turn-based: flip two cards; a match scores and keeps the turn.
 * Card faces are hidden from every client until flipped — the server never sends unrevealed symbols.
 */

const config = z.object({
  pairs: z.union([z.literal(8), z.literal(12), z.literal(18)]).default(12),
  turnSeconds: z.number().int().min(0).max(60).default(20),
});
export type MemoryConfig = z.infer<typeof config>;

const action = z.object({ type: z.literal('flip'), index: z.number().int().min(0).max(35) });
export type MemoryAction = z.infer<typeof action>;

export interface MemoryState {
  cfg: MemoryConfig;
  names: Record<string, string>;
  order: string[];
  cards: string[];
  matchedBy: (string | null)[];
  flipped: number[];
  phase: 'pick' | 'peek' | 'done';
  turn: number;
  scores: Record<string, number>;
  left: string[];
  deadline: number | null;
}

const PEEK_MS = 1400;

export const memoryCards: GameModule<MemoryState, MemoryAction, MemoryConfig> = {
  meta: {
    id: 'memory-cards',
    name: 'Memory Cards',
    tagline: 'Flip two. Remember everything.',
    category: 'board',
    minPlayers: 2,
    maxPlayers: 6,
    difficulty: 'easy',
    avgMinutes: 6,
    accent: 'blue',
    rules: [
      'All cards start face down. On your turn, flip any two.',
      'If they match, you keep the pair and go again.',
      'If they don’t, everyone gets a quick look before they flip back — remember them!',
      'When every pair is found, the player with the most pairs wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 6, 'Memory Cards needs 2–6 players');
    const symbols = ctx.rng.shuffle(MEMORY_SYMBOLS).slice(0, cfg.pairs);
    const order = ctx.rng.shuffle(players).map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order,
      cards: ctx.rng.shuffle([...symbols, ...symbols]),
      matchedBy: Array(cfg.pairs * 2).fill(null),
      flipped: [],
      phase: 'pick',
      turn: 0,
      scores: Object.fromEntries(order.map((p) => [p, 0])),
      left: [],
      deadline: later(ctx.now, cfg.turnSeconds),
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase === 'pick', state.phase === 'done' ? 'The game is over' : 'Wait for the cards to flip back');
    assertGame(state.order[state.turn] === playerId, "It's not your turn");
    return flip(structuredClone(state), act.index, ctx.now);
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    if (s.phase === 'peek') {
      s.flipped = [];
      s.phase = 'pick';
      s.turn = nextActive(s.order, s.turn, (p) => s.left.includes(p));
      s.deadline = later(ctx.now, s.cfg.turnSeconds);
      return s;
    }
    // Timeout: flip random face-down cards for the idle player.
    const hidden = s.cards.map((_, i) => i).filter((i) => s.matchedBy[i] === null && !s.flipped.includes(i));
    let next = flip(s, ctx.rng.pick(hidden), ctx.now);
    if (next.phase === 'pick' && next.flipped.length === 1) {
      const rest = next.cards.map((_, i) => i).filter((i) => next.matchedBy[i] === null && !next.flipped.includes(i));
      next = flip(next, ctx.rng.pick(rest), ctx.now);
    }
    return next;
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    if (s.order.filter((p) => !s.left.includes(p)).length <= 1) {
      s.phase = 'done';
      s.deadline = null;
      return s;
    }
    if (s.order[s.turn] === playerId) {
      s.flipped = [];
      s.phase = 'pick';
      s.turn = nextActive(s.order, s.turn, (p) => s.left.includes(p));
      s.deadline = later(ctx.now, s.cfg.turnSeconds);
    }
    return s;
  },

  view(s) {
    // Only matched or currently flipped cards reveal their symbol.
    return { ...s, cards: s.cards.map((c, i) => (s.matchedBy[i] !== null || s.flipped.includes(i) ? c : null)) };
  },

  activePlayers: (s) => (s.phase === 'pick' ? [s.order[s.turn]!] : []),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const eligible = s.order.filter((p) => !s.left.includes(p));
    const r = rankOutcome(s.scores, eligible);
    return {
      winners: r.winners,
      draw: r.draw,
      scores: s.scores,
      summary: r.draw ? `Tie at ${r.top} pairs` : `${s.names[r.winners[0]!]} found ${r.top} pairs`,
      stats: Object.fromEntries(s.order.map((p) => [p, { pairs: s.scores[p] ?? 0 }])),
    };
  },
};

function flip(s: MemoryState, index: number, now: number): MemoryState {
  assertGame(index >= 0 && index < s.cards.length, 'That card isn’t on the table');
  assertGame(s.matchedBy[index] === null, 'That pair is already taken');
  assertGame(!s.flipped.includes(index), 'That card is already face up');
  s.flipped.push(index);
  if (s.flipped.length < 2) {
    s.deadline = later(now, s.cfg.turnSeconds);
    return s;
  }
  const [a, b] = s.flipped as [number, number];
  const player = s.order[s.turn]!;
  if (s.cards[a] === s.cards[b]) {
    s.matchedBy[a] = player;
    s.matchedBy[b] = player;
    s.scores[player] = (s.scores[player] ?? 0) + 1;
    s.flipped = [];
    if (s.matchedBy.every((m) => m !== null)) {
      s.phase = 'done';
      s.deadline = null;
    } else s.deadline = later(now, s.cfg.turnSeconds);
    return s;
  }
  s.phase = 'peek';
  s.deadline = now + PEEK_MS;
  return s;
}
