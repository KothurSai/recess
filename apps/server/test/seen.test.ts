import { describe, expect, it } from 'vitest';
import { WYR_PACKS, deal, seededRng } from '@recess/shared';
import { MemoryStore } from '../src/lib/store.js';
import { RoomManager } from '../src/rooms/RoomManager.js';
import { SeenMemory } from '../src/rooms/seen.js';

const G = 'would-you-rather';
const items = Object.values(WYR_PACKS).flatMap((p) => p.prompts.map((q) => q.join('|')));

describe('questions people have already had', () => {
  it('stay away after a restart, for anyone who sits with them, and are forgotten with the account', async () => {
    const store = new MemoryStore();
    const one = new SeenMemory(store);
    await one.load(G, ['asha', 'bala']);
    const had = deal({ rng: seededRng(1), seen: one.for(G, ['asha', 'bala']) }, items, 90);
    await one.flush();
    const two = new SeenMemory(store);
    await two.load(G, ['asha', 'chitra']);
    const next = deal({ rng: seededRng(1), seen: two.for(G, ['asha', 'chitra']) }, items, items.length - 90);
    expect(next.filter((q) => had.includes(q))).toEqual([]);
    // What's saved is a list of codes, not questions.
    expect((await store.get(`seen:${G}:asha`))!).toMatch(/^[a-z0-9 ]+$/);
    await two.forget('asha');
    expect(await store.keys('seen:would-you-rather:asha')).toEqual([]);
  });

  it('something dealt while the saved list is still loading is kept too', async () => {
    const store = new MemoryStore();
    await store.set(`seen:${G}:dev`, 'aaa bbb');
    const m = new SeenMemory(store);
    const loading = m.load(G, ['dev']);
    m.for(G, ['dev'])!.mark(['ccc']);
    await loading;
    await m.flush();
    expect(await store.get(`seen:${G}:dev`)).toBe('aaa bbb ccc');
  });

  it('games without questions keep no list', () => expect(new SeenMemory(new MemoryStore()).for('ludo', ['a'])).toBeUndefined());

  it('a real room: 15 rounds of rematches against a bot, no question twice', async () => {
    const seen: string[][] = [];
    const views = new Map<string, { game: { rounds: { options?: [string, string]; a?: string; b?: string }[] } | null }>();
    const rooms = new RoomManager(
      ((_id: string, ev: string, data: never) => { if (ev === 'room:state') views.set('me', data); }) as never,
      { recordMatch: async () => null, isBlocked: async () => false },
      new MemoryStore(),
      { graceMs: 1000 },
    );
    const me = { id: 'me', username: 'me', displayName: 'Me', avatar: 'ghost', isGuest: true };
    for (let i = 0; i < 15; i++) {
      await rooms.createWithBots(me, G);
      const v = views.get('me')!;
      seen.push(v.game!.rounds.map((r) => JSON.stringify(r)));
      rooms.leave('me');
    }
    rooms.shutdown();
    const all = seen.flat();
    expect(all).toHaveLength(90);
    expect(new Set(all).size).toBe(90);
  });
});
