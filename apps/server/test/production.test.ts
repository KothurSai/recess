import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { io as ioc } from 'socket.io-client';
import { SERVER_RESTARTING, type TicTacToeState } from '@recess/shared';
import { Handover } from '../src/lib/handover.js';
import { MemoryStore } from '../src/lib/store.js';
import { aid, connect, registerUser, resetDb, startServer, type TestServer } from './helpers.js';

const quiet = { info() {}, warn() {} };
let store: MemoryStore;
let old: TestServer;
beforeAll(async () => {
  await resetDb();
  store = new MemoryStore();
  old = await startServer({}, store);
});
afterAll(() => old.close().catch(() => undefined));

describe('production networking', () => {
  it('refuses sockets opened by other websites', async () => {
    const u = await registerUser(old.url);
    const s = ioc(old.url, { transports: ['websocket'], reconnection: false, forceNew: true, extraHeaders: { cookie: u.client.cookie, origin: 'https://evil.example' } });
    await expect(new Promise<void>((ok, no) => { s.on('connect', () => ok()); s.on('connect_error', no); })).rejects.toThrow();
    s.disconnect();
  });

  it('health check never queries the database, so Neon can sleep', async () => {
    const spy = vi.spyOn(old.built.deps.db, 'execute');
    expect((await (await fetch(`${old.url}/api/health`)).json())).toMatchObject({ ok: true, ready: true });
    expect(spy).not.toHaveBeenCalled();
    expect((await (await fetch(`${old.url}/api/health/deep`)).json())).toMatchObject({ database: 'ok' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('overlapping deploys', () => {
  it('the new version takes a running game over only after the old one hands it back', async () => {
    const [a, b] = [await registerUser(old.url), await registerUser(old.url)];
    const pa = await connect(old.url, a.client.cookie, a.id);
    const pb = await connect(old.url, b.client.cookie, b.id);
    const { data } = await pa.emit<{ code: string }>('room:create', { gameId: 'tic-tac-toe', isPrivate: true, config: { turnSeconds: 0 } });
    const code = data!.code;
    await pb.emit('room:join', { code });
    await pb.emit('room:ready', { ready: true });
    await pa.emit('room:start');
    const first = ((await pa.waitFor((s) => s.status === 'playing')).game as TicTacToeState).players[0];

    // Deploy: the new version boots while the old one is still serving the game.
    const next = await startServer({}, store);
    expect(next.built.rt.rooms.has(code)).toBe(false);
    const early = await connect(next.url, a.client.cookie, a.id);
    const joining = early.emit('room:join', { code });
    // A move made on the old version during the overlap must not be lost.
    expect((await (first === a.id ? pa : pb).emit('game:action', { actionId: aid(), action: { type: 'place', cell: 4 } })).ok).toBe(true);
    await old.close();
    let r = await joining;
    if (!r.ok) {
      expect(r.error).toBe(SERVER_RESTARTING);
      await new Promise((ok) => setTimeout(ok, 1500));
      r = await early.emit('room:join', { code });
    }
    expect(r.ok).toBe(true);
    const s = await early.waitFor((x) => x.code === code && x.status === 'playing');
    expect((s.game as TicTacToeState).board[4]).not.toBeNull();
    expect(s.players.find((p) => p.id === a.id)!.connected).toBe(true);
    early.socket.disconnect();
    await next.close();
  }, 20_000);

  it('takes over from a crashed instance once its claim expires', async () => {
    const st = new MemoryStore();
    await st.set('owner', 'crashed', 1);
    let acquired = 0;
    const h = new Handover(st, async () => void acquired++, quiet);
    await h.start();
    expect(h.ready).toBe(false);
    await h.wait(4000);
    expect(h.ready).toBe(true);
    expect(acquired).toBe(1);
    await h.release();
    expect(await st.get('owner')).toBeNull();
  });
});
