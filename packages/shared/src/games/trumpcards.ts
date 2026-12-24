import { z } from 'zod';
import { assertGame, type GameModule } from '../engine.js';
import { CARD_STAT_LABELS, CARD_STATS, DECK, cardFor, type CardStat } from '../data/cards.js';
import { parseWith } from './util.js';
import { later, nextActive, rankOutcome } from './turns.js';

/**
 * Trump Cards: everyone holds a face-down pile and sees only their own top card. The leader calls
 * a number from theirs; the highest one takes every top card and leads the next round. Equal highs
 * leave the cards in the middle for whoever wins next. Most cards at the end wins.
 */
const REVEAL_MS = 3800;

const config = z.object({
  cards: z.union([z.literal(5), z.literal(8), z.literal(10)]).default(8),
  rounds: z.union([z.literal(10), z.literal(20), z.literal(40)]).default(20),
  turnSeconds: z.union([z.literal(10), z.literal(20), z.literal(30)]).default(20),
});
export type TrumpConfig = z.infer<typeof config>;
const action = z.object({ type: z.literal('call'), stat: z.enum(CARD_STATS) });
export type TrumpAction = z.infer<typeof action>;

export interface TrumpReveal { stat: CardStat; cards: Record<string, string>; winner: string | null; took: number; by: string; auto: boolean }
export interface TrumpState {
  cfg: TrumpConfig;
  names: Record<string, string>;
  order: string[];
  /** Top card first. Never sent to anyone; see `view`. */
  piles: Record<string, string[]>;
  pot: string[];
  leader: string;
  round: number;
  phase: 'call' | 'reveal' | 'done';
  last: TrumpReveal | null;
  left: string[];
  won: Record<string, number>;
  deadline: number | null;
}
/** What a player gets: their own top card, how many cards everyone has, and the last reveal. */
export interface TrumpView extends Omit<TrumpState, 'piles' | 'pot'> { counts: Record<string, number>; pot: number; mine: string | null }

const holding = (s: TrumpState) => s.order.filter((p) => !s.left.includes(p) && s.piles[p]!.length > 0);

function call(s: TrumpState, stat: CardStat, now: number, auto: boolean): TrumpState {
  const inRound = holding(s);
  const cards = Object.fromEntries(inRound.map((p) => [p, s.piles[p]!.shift()!]));
  const value = (p: string) => cardFor(cards[p]!)!.stats[stat];
  const top = Math.max(...inRound.map(value));
  const best = inRound.filter((p) => value(p) === top);
  const winner = best.length === 1 ? best[0]! : null;
  // The winner's own card goes back first, then the rest: a fixed order, so nobody can arrange a pile.
  const all = [...(winner ? [cards[winner]!] : []), ...inRound.filter((p) => p !== winner).map((p) => cards[p]!)];
  s.last = { stat, cards, winner, took: winner ? all.length + s.pot.length : 0, by: s.leader, auto };
  if (winner) {
    s.piles[winner]!.push(...all, ...s.pot);
    s.pot = [];
    s.won[winner] = (s.won[winner] ?? 0) + 1;
    s.leader = winner;
  } else s.pot.push(...all);
  s.phase = 'reveal';
  s.deadline = now + REVEAL_MS;
  return s;
}

function next(s: TrumpState, now: number): TrumpState {
  const alive = holding(s);
  if (alive.length <= 1 || s.round >= s.cfg.rounds) {
    s.phase = 'done';
    s.deadline = null;
    return s;
  }
  if (!alive.includes(s.leader)) s.leader = s.order[nextActive(s.order, s.order.indexOf(s.leader), (p) => !alive.includes(p))]!;
  s.round += 1;
  s.phase = 'call';
  s.deadline = later(now, s.cfg.turnSeconds);
  return s;
}

export const trumpCards: GameModule<TrumpState, TrumpAction, TrumpConfig> = {
  meta: {
    id: 'trump-cards',
    name: 'Trump Cards',
    tagline: 'Call your best number. Highest takes the lot.',
    category: 'party',
    minPlayers: 2,
    maxPlayers: 6,
    difficulty: 'easy',
    avgMinutes: 4,
    accent: 'purple',
    rules: [
      'Everyone gets a pile of cards, one for each RECESS game, and sees only their own top card.',
      'The leader calls a number from their card: Brains, Luck, Speed, Noise or Legend.',
      'All top cards turn over. The highest number takes them all and leads the next round.',
      'If the highest is a tie, the cards stay in the middle for the next winner.',
      'No cards left means you’re out. When the rounds run out, the biggest pile wins.',
    ],
  },
  defaultConfig: config.parse({}),
  parseConfig: (raw) => parseWith(config, raw ?? {}),
  parseAction: (raw) => parseWith(action, raw),

  init(players, cfg, ctx) {
    assertGame(players.length >= 2 && players.length <= 6, 'Trump Cards is for 2–6 players');
    const deck = ctx.rng.shuffle(DECK.map((c) => c.id));
    const each = Math.min(cfg.cards, Math.floor(deck.length / players.length));
    const order = players.map((p) => p.id);
    return {
      cfg,
      names: Object.fromEntries(players.map((p) => [p.id, p.name])),
      order,
      piles: Object.fromEntries(order.map((p, i) => [p, deck.slice(i * each, (i + 1) * each)])),
      pot: [],
      leader: ctx.rng.pick(order),
      round: 1,
      phase: 'call',
      last: null,
      left: [],
      won: Object.fromEntries(order.map((p) => [p, 0])),
      deadline: later(ctx.now, cfg.turnSeconds + 3),
    };
  },

  apply(state, playerId, act, ctx) {
    assertGame(state.phase === 'call', 'Wait for the next round');
    assertGame(state.leader === playerId, 'It’s not your call');
    return call(structuredClone(state), act.stat, ctx.now, false);
  },

  deadline: (s) => (s.phase === 'done' ? null : s.deadline),

  tick(state, ctx) {
    if (state.phase === 'done' || state.deadline === null || ctx.now < state.deadline) return state;
    const s = structuredClone(state);
    // Too slow: the call is made at random, so running down the clock never helps.
    return s.phase === 'call' ? call(s, ctx.rng.pick(CARD_STATS), ctx.now, true) : next(s, ctx.now);
  },

  removePlayer(state, playerId, ctx) {
    if (state.phase === 'done' || state.left.includes(playerId)) return state;
    const s = structuredClone(state);
    s.left.push(playerId);
    // Their cards go to the middle, up for grabs.
    s.pot.push(...s.piles[playerId]!);
    s.piles[playerId] = [];
    const alive = holding(s);
    if (alive.length <= 1) {
      s.phase = 'done';
      s.deadline = null;
    } else if (s.phase === 'call' && s.leader === playerId) {
      s.leader = s.order[nextActive(s.order, s.order.indexOf(playerId), (p) => !alive.includes(p))]!;
      s.deadline = later(ctx.now, s.cfg.turnSeconds);
    }
    return s;
  },

  view(s, viewer) {
    const { piles, pot, ...rest } = s;
    return { ...rest, pot: pot.length, counts: Object.fromEntries(s.order.map((p) => [p, piles[p]!.length])), mine: viewer && s.phase === 'call' ? (piles[viewer]?.[0] ?? null) : null } as unknown as TrumpState;
  },

  activePlayers: (s) => (s.phase === 'call' ? [s.leader] : []),

  outcome(s) {
    if (s.phase !== 'done') return null;
    const scores = Object.fromEntries(s.order.map((p) => [p, s.piles[p]!.length]));
    const stats = Object.fromEntries(s.order.map((p) => [p, { rounds: s.won[p]! }]));
    const eligible = s.order.filter((p) => !s.left.includes(p));
    const r = rankOutcome(scores, eligible);
    if (r.draw) return { winners: [], draw: true, scores, stats, summary: `Tied on ${r.top} cards` };
    return { winners: r.winners, draw: false, scores, stats, summary: `${s.names[r.winners[0]!]} finished with ${r.top} card${r.top === 1 ? '' : 's'}` };
  },
};

export const statLine = (id: string, stat: CardStat) => `${CARD_STAT_LABELS[stat]} ${cardFor(id)?.stats[stat] ?? 0}`;
