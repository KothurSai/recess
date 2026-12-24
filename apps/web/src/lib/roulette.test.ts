import { describe, expect, it } from 'vitest';
import { getGame, seededRng } from '@recess/shared';
import { gamesFor, spin } from '@/lib/roulette';

describe('game roulette', () => {
  it('every rule it shows is one the server accepts and keeps', () => {
    const r = seededRng(3);
    const seen = new Set<string>();
    for (let i = 0; i < 6000; i++) {
      const s = spin(2 + (i % 7), undefined, () => r.next());
      const parsed = getGame(s.game.id)!.parseConfig(s.config) as Record<string, unknown>;
      for (const [k, v] of Object.entries(s.config)) {
        expect([s.game.id, k, parsed[k]]).toEqual([s.game.id, k, v]);
        seen.add(`${s.game.id}:${k}`);
      }
    }
    expect(seen.size).toBeGreaterThan(30);
  });
  it('only offers games that fit the group, and never the same one twice running', () => {
    const r = seededRng(7);
    for (const n of [2, 3, 5, 8]) {
      expect(gamesFor(n).length).toBeGreaterThan(3);
      let last = '';
      for (let i = 0; i < 200; i++) {
        const s = spin(n, last, () => r.next());
        expect(s.game.id).not.toBe(last);
        expect(s.game.minPlayers <= n && s.game.maxPlayers >= n && !s.game.privateOnly).toBe(true);
        last = s.game.id;
      }
    }
  });
});
