import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { RoomSnapshot } from '@recess/shared';
import { connect, registerUser, resetDb, startServer, type TestServer } from './helpers.js';

/** Rooms where nobody does anything close by themselves. Here “10 minutes” is 3 seconds, with the notice halfway. */
let srv: TestServer;
beforeAll(async () => {
  await resetDb();
  srv = await startServer({ ROOM_IDLE_MINUTES: '0.05' });
});
afterAll(() => srv.close());
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('quiet rooms', () => {
  it('warn, then close, even with both players connected', async () => {
    const [a, b] = [await registerUser(srv.url), await registerUser(srv.url)];
    const [pa, pb] = [await connect(srv.url, a.client.cookie, a.id), await connect(srv.url, b.client.cookie, b.id)];
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'sos', isPrivate: true });
    await pb.emit('room:join', { code: data!.code });
    const closed = [pa, pb].map((p) => p.waitEvent<{ reason: string }>('room:closed', 6000));
    const warned = await pb.waitFor((s: RoomSnapshot) => !!s.closesAt, 4000);
    expect(warned.closesAt! - warned.serverNow).toBeGreaterThan(0);
    for (const c of closed) expect((await c).reason).toMatch(/Nothing happened/);
    expect(srv.built.rt.rooms.has(data!.code)).toBe(false);
    // Both are free to start something else.
    expect((await pa.emit('room:create', { gameId: 'sos', isPrivate: true })).ok).toBe(true);
    pa.socket.disconnect();
    pb.socket.disconnect();
  });

  it('stay open while anyone does something; syncing and rejoining don’t count', async () => {
    const u = await registerUser(srv.url);
    const p = await connect(srv.url, u.client.cookie, u.id);
    const { data } = await p.emit<{ code: string }>('room:create', { gameId: 'sos', isPrivate: true });
    await p.waitFor((s: RoomSnapshot) => !!s.closesAt, 4000);
    expect((await p.emit('room:stay')).ok).toBe(true);
    expect(p.last!.closesAt).toBeUndefined();
    for (let i = 0; i < 4; i++) {
      await wait(1000);
      await p.emit('room:chat', { text: `still here ${i}` });
    }
    expect(srv.built.rt.rooms.has(data!.code)).toBe(true);
    const closed = p.waitEvent('room:closed', 5000);
    for (let i = 0; i < 3; i++) {
      await wait(700);
      await p.emit('room:sync');
      await p.emit('room:join', { code: data!.code });
    }
    await closed;
    p.socket.disconnect();
  }, 15_000);

  it('a game that only bots keep moving closes too', async () => {
    const u = await registerUser(srv.url);
    const p = await connect(srv.url, u.client.cookie, u.id);
    await p.emit('bot:play', { gameId: 'kabaddi' });
    expect(((await p.waitEvent('room:closed', 6000)) as { reason: string }).reason).toMatch(/Nothing happened/);
    p.socket.disconnect();
  });
});
