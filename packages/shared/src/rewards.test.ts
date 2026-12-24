import { describe, expect, it } from 'vitest';
import { AVATARS, BOT_PERSONAS, CHAKRI_FINISHES, SHOP_ITEMS, avatarKey, callUrl, chakriId, dealsFor, drawChakri, isFreeAvatar, listGameMeta, parseChakri, priceToday, shopItem } from './index.js';

const games = listGameMeta().map((g) => g.id);
/** Small repeatable random source. */
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

describe('packets', () => {
  it('never repeats a chakri, and finds every one before running out', () => {
    const owned = new Set<string>();
    const rnd = seeded(42);
    for (let i = 0; i < games.length * 4; i++) {
      const id = drawChakri(owned, games, new Set(['ludo']), rnd)!;
      expect(owned.has(id)).toBe(false);
      expect(parseChakri(id)).not.toBeNull();
      owned.add(id);
    }
    expect(owned.size).toBe(128);
    expect(drawChakri(owned, games, new Set(), rnd)).toBeNull();
  });

  it('follows the odds shown to players', () => {
    expect(CHAKRI_FINISHES.reduce((n, f) => n + f.odds, 0)).toBe(100);
    const rnd = seeded(7);
    const seen = [0, 0, 0, 0];
    for (let i = 0; i < 20_000; i++) seen[parseChakri(drawChakri(new Set(), games, new Set(), rnd)!)!.n - 1]! += 1;
    CHAKRI_FINISHES.forEach((f, i) => expect(Math.abs(seen[i]! / 200 - f.odds)).toBeLessThan(1.5));
  });

  it('favours games you play', () => {
    const rnd = seeded(3);
    let ludo = 0;
    for (let i = 0; i < 6000; i++) if (parseChakri(drawChakri(new Set(), games, new Set(['ludo']), rnd)!)!.game === 'ludo') ludo++;
    expect(ludo / 6000).toBeGreaterThan(2 / games.length);
  });

  it('are not for sale', () => {
    expect(SHOP_ITEMS.some((i) => i.id.startsWith('chakri') || /packet/i.test(i.name))).toBe(false);
    expect(chakriId('snake-and-ladder', 3)).toBe('chakri-snake-and-ladder-3');
  });
});

describe('shop', () => {
  it('has unique ids and four different daily picks, never an earned item', () => {
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(SHOP_ITEMS.length);
    for (let d = 1; d <= 28; d++) {
      const day = `2027-02-${String(d).padStart(2, '0')}`;
      const deals = dealsFor(day);
      expect(deals).toEqual(dealsFor(day));
      expect(new Set(deals).size).toBe(4);
      for (const id of deals) {
        const item = shopItem(id)!;
        expect(item.mastery).toBeFalsy();
        expect(priceToday(item, deals)).toBeLessThan(item.price);
        expect(priceToday(item, [])).toBe(item.price);
      }
    }
  });
});

describe('avatars', () => {
  it('keeps old accounts working and gives every bot a character', () => {
    for (const old of ['fox', 'owl', 'cat', 'dog', 'panda', 'tiger', 'frog', 'monkey', 'penguin', 'koala', 'lion', 'unicorn', 'octopus', 'robot', 'alien', 'ghost']) {
      expect(isFreeAvatar(old)).toBe(true);
      expect(AVATARS).toContain(avatarKey(old));
    }
    expect(isFreeAvatar('avatar-dragon')).toBe(false);
    for (const p of BOT_PERSONAS) expect(AVATARS).toContain(p.avatar);
  });
});

describe('call links', () => {
  it('accepts real calls and nothing else', () => {
    expect(callUrl('meet.google.com/abc-defg-hij')).toBe('https://meet.google.com/abc-defg-hij');
    expect(callUrl('https://us05web.zoom.us/j/123456?pwd=aB.1')).toBe('https://us05web.zoom.us/j/123456?pwd=aB.1');
    for (const bad of ['http://meet.google.com/abc', 'https://meet.google.com', 'https://meet.google.com/new', 'https://evil.com/meet.google.com', 'https://meet.google.com.evil.com/abc', 'https://notzoom.us/j/1', 'https://a@meet.google.com/abc', 'javascript:alert(1)', 'https://meet.google.com:8080/abc', 'https://zoom.us/j/1" onclick="x', '']) expect(callUrl(bad), bad).toBeNull();
  });
});
