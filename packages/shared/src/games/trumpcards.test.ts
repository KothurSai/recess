import { describe, expect, it } from 'vitest';
import { CARD_STATS, DECK } from '../data/cards.js';
import { GAME_MODULES } from '../registry.js';
import { trumpCards, type TrumpState, type TrumpView } from './trumpcards.js';
import { P, start } from './test-helpers.js';

const count = (s: TrumpState) => Object.values(s.piles).flat().length + s.pot.length;

describe('the deck', () => {
  it('has exactly one card per game', () => expect(DECK.map((c) => c.id).sort()).toEqual(Object.keys(GAME_MODULES).sort()));
  it('is fair: every number is 1–99, no two cards tie on anything, and each card is in the top half somewhere', () => {
    for (const s of CARD_STATS) {
      const v = DECK.map((c) => c.stats[s]);
      expect(Math.min(...v)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...v)).toBeLessThanOrEqual(99);
      expect(new Set(v).size, s).toBe(v.length);
    }
    for (const c of DECK) expect(CARD_STATS.some((s) => DECK.filter((d) => d.stats[s] > c.stats[s]).length < DECK.length / 2), c.id).toBe(true);
  });
});

describe('Trump Cards', () => {
  it('the highest number takes every top card and leads next', () => {
    let { state, ctx } = start(trumpCards, P(3), { cards: 5 });
    state = { ...(state as TrumpState), leader: 'p1', piles: { p1: ['ludo', 'sos'], p2: ['snake-and-ladder', 'goli'], p3: ['type-racer', 'carrom'] } };
    expect(() => trumpCards.apply(state, 'p2', { type: 'call', stat: 'luck' }, ctx)).toThrow(/not your call/);
    let s = trumpCards.apply(state, 'p1', { type: 'call', stat: 'luck' }, ctx);
    expect(s.last).toMatchObject({ winner: 'p2', took: 3, stat: 'luck' });
    expect(s.piles.p2).toEqual(['goli', 'snake-and-ladder', 'ludo', 'type-racer']);
    s = trumpCards.tick!(s, ctx.advance(4000));
    expect(s).toMatchObject({ phase: 'call', leader: 'p2', round: 2 });
    expect(trumpCards.activePlayers(s)).toEqual(['p2']);
  });
  it('a tie leaves the cards in the middle for the next winner', () => {
    const { state, ctx } = start(trumpCards, P(2), { cards: 5 });
    let s = { ...(state as TrumpState), leader: 'p1', piles: { p1: ['ludo', 'ludo', 'sos'], p2: ['ludo', 'goli', 'sos'] } };
    s = trumpCards.apply(s, 'p1', { type: 'call', stat: 'legend' }, ctx);
    expect(s.last!.winner).toBeNull();
    expect(s.pot).toHaveLength(2);
    s = trumpCards.apply(trumpCards.tick!(s, ctx.advance(4000)), 'p1', { type: 'call', stat: 'legend' }, ctx);
    expect(s.last).toMatchObject({ winner: 'p1', took: 4 });
  });
  it('nobody is ever sent a card they shouldn’t see', () => {
    const { state } = start(trumpCards, P(3), { cards: 8 });
    const s = state as TrumpState;
    for (const viewer of ['p1', null]) {
      const v = trumpCards.view(s, viewer) as unknown as TrumpView;
      const text = JSON.stringify(v);
      for (const c of Object.values(s.piles).flat()) if (c !== (viewer ? s.piles[viewer]![0] : '')) expect(text).not.toContain(`"${c}"`);
      expect(v.mine).toBe(viewer ? s.piles[viewer]![0] : null);
      expect(v.counts).toEqual({ p1: 8, p2: 8, p3: 8 });
    }
  });
  it('keeps every card in play, whatever happens', () => {
    for (let n = 2; n <= 6; n++) {
      let { state, ctx } = start(trumpCards, P(n), { cards: 10, rounds: 40 });
      let s = state as TrumpState;
      const total = count(s);
      if (n > 3) s = trumpCards.removePlayer!(s, 'p2', ctx);
      while (!trumpCards.outcome(s)) {
        s = trumpCards.tick!(s, ctx.advance(60_000));
        expect(count(s)).toBe(total);
      }
    }
  });
  it('the last one holding cards wins when the others leave', () => {
    const { state, ctx } = start(trumpCards, P(2));
    expect(trumpCards.outcome(trumpCards.removePlayer!(state, 'p1', ctx))!.winners).toEqual(['p2']);
  });
});
