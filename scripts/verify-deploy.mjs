// End-to-end check of a deployed RECESS. It plays real games over the public internet, then deletes its test guests.
//   npm run verify -- https://recess-xxxx.onrender.com
import { io } from 'socket.io-client';

const base = (process.argv[2] ?? '').replace(/\/$/, '');
if (!/^https?:\/\//.test(base)) { console.error('Usage: npm run verify -- https://your-site.onrender.com'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = async (name, fn) => {
  try { const note = await fn(); console.log(`  PASS  ${name}${note ? ` (${note})` : ''}`); }
  catch (e) { failed++; console.log(`  FAIL  ${name}: ${e.message}`); }
};
const must = (ok, msg) => { if (!ok) throw new Error(msg); };
const players = [];

async function guest(name) {
  const r = await fetch(`${base}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ displayName: name, ageConfirmed: true }) });
  must(r.ok, `could not create a guest (${r.status} ${await r.clone().text()})`);
  const set = r.headers.getSetCookie();
  const p = { cookie: set.map((c) => c.split(';')[0]).join('; '), secure: set.some((c) => /secure/i.test(c)), id: (await r.json()).user.id, snap: null, snaps: 0 };
  players.push(p);
  return p;
}
function connect(p, transports = ['websocket'], origin = base) {
  return new Promise((ok, no) => {
    const s = io(base, { transports, extraHeaders: { cookie: p.cookie, origin }, forceNew: true, reconnection: false, timeout: 15000 });
    s.on('room:state', (x) => { if (!p.snap || x.code !== p.snap.code || x.version >= p.snap.version) p.snap = x; p.snaps++; });
    s.once('connect', () => { p.s = s; ok(s); });
    s.once('connect_error', (e) => { s.disconnect(); no(new Error(e.message)); });
  });
}
const emit = async (p, ev, d = {}) => { const r = await p.s.timeout(10000).emitWithAck(ev, d); must(r.ok, `${ev}: ${r.error}`); return r.data; };
const act = (p, action) => p.s.timeout(10000).emitWithAck('game:action', { actionId: crypto.randomUUID(), action });
async function until(p, pred, what, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (p.snap && pred(p.snap)) return p.snap; await sleep(20); } throw new Error(`timed out waiting for ${what}`); }

console.log(`\nChecking ${base}\n`);
const tag = Math.random().toString(36).slice(2, 8); // names are unique on the site
await check('Site is awake', async () => {
  const t = Date.now();
  for (;;) {
    try { const r = await fetch(`${base}/api/health`); if (r.ok && (await r.json()).ok) break; } catch { /* still waking */ }
    must(Date.now() - t < 180000, 'no healthy answer after 3 minutes');
    await sleep(3000);
  }
  return `${((Date.now() - t) / 1000).toFixed(1)}s`;
});
if (failed) process.exit(1);
await check('Database answers', async () => { const d = await (await fetch(`${base}/api/health/deep`)).json(); must(d.database === 'ok', JSON.stringify(d)); });
await check('Live rooms are stored outside the server (survive restarts)', async () => { const d = await (await fetch(`${base}/api/health`)).json(); must(d.store === 'redis', 'using memory: REDIS_URL is missing or unreachable'); });
await check('Web app loads and points at this address', async () => { const h = await (await fetch(base)).text(); must(h.includes('id="root"'), 'not the web app'); must(h.includes(`${base}/og-image.png`), 'share-image URL is wrong: check WEB_ORIGIN'); must(!/localhost/.test(h) || /localhost/.test(base), 'page mentions localhost'); });

let a, b, code;
await check('Two separate guests can sign in', async () => { a = await guest(`VerifyA${tag}`); b = await guest(`VerifyB${tag}`); must(!base.startsWith('https') || a.secure, 'session cookie is not Secure'); });
if (!a || !b) process.exit(1);
await check('Secure WebSocket connects', async () => { await connect(a); await connect(b); return a.s.io.engine.transport.name; });
await check('Falls back to long-polling when WebSockets are blocked', async () => { const c = await guest(`VerifyC${tag}`); await connect(c, ['polling']); const n = c.s.io.engine.transport.name; c.s.disconnect(); return n; });
await check('Other websites are refused', async () => { let opened = false; const p = { cookie: a.cookie }; try { (await connect(p, ['websocket'], 'https://evil.example')).disconnect(); opened = true; } catch { /* expected */ } must(!opened, 'a foreign origin was accepted'); });
await check('Create and join a room by code', async () => { code = (await emit(a, 'room:create', { gameId: 'tic-tac-toe', isPrivate: true })).code; await emit(b, 'room:join', { code }); await until(a, (s) => s.players.length === 2, 'the second player'); await until(b, (s) => s.players.length === 2, 'the room'); return code; });
await check('Moves reach the other player; the server enforces turns', async () => {
  await emit(b, 'room:ready', { ready: true }); await emit(a, 'room:start');
  await until(b, (s) => s.status === 'playing', 'the game to start'); await until(a, (s) => s.status === 'playing', 'the game to start');
  const x = a.snap.game.players[0] === a.id ? a : b; const o = x === a ? b : a;
  must(!(await act(o, { type: 'place', cell: 8 })).ok, 'an out-of-turn move was accepted');
  const t = Date.now(); must((await act(x, { type: 'place', cell: 0 })).ok, 'a legal move was rejected');
  await until(o, (s) => s.game.board[0] !== null, 'the move'); return `${Date.now() - t} ms`;
});
await check('A dropped player rejoins the same game', async () => { a.s.disconnect(); a.snap = null; await until(b, (s) => s.players.some((p) => p.id === a.id && !p.connected), 'the disconnect'); await connect(a); await emit(a, 'room:sync'); const s = await until(a, (x) => x.code === code && x.status === 'playing', 'the game'); must(s.game.board[0] !== null, 'the board was lost'); });
await check('Game finishes the same for both and is saved', async () => {
  const x = a.snap.game.players[0] === a.id ? a : b; const o = x === a ? b : a;
  for (const [p, cell] of [[o, 4], [x, 1], [o, 5], [x, 2]]) { const r = await act(p, { type: 'place', cell }); must(r.ok, r.error); }
  const [s1, s2] = await Promise.all([a, b].map((p) => until(p, (s) => s.status === 'finished' && s.matchId, 'the saved result')));
  must(s1.outcome.winners[0] === x.id && s2.outcome.winners[0] === x.id, 'players disagree on the winner');
});
await check('Real-time movement (Kabaddi)', async () => {
  await emit(a, 'room:leave'); await emit(b, 'room:leave'); a.snap = b.snap = null;
  const { code: c } = await emit(a, 'room:create', { gameId: 'kabaddi', isPrivate: true }); await emit(b, 'room:join', { code: c }); await emit(b, 'room:ready', { ready: true }); await emit(a, 'room:start');
  const s = await until(b, (x) => x.game?.phase === 'raid', 'a raid'); const r = s.game.raider === a.id ? a : b; const x0 = s.game.players[r.id].x;
  void act(r, { type: 'input', dx: s.game.attacking === 0 ? 1 : -1, dy: 0 });
  const w = r === a ? b : a; await until(w, (x) => Math.abs(x.game.players[r.id].x - x0) > 60, 'movement'); w.snaps = 0; await sleep(3000);
  const rate = w.snaps / 3; must(rate > 6, `only ${rate.toFixed(1)} updates a second`); return `${rate.toFixed(1)} updates/s`;
});
for (const p of players) { p.s?.disconnect(); await fetch(`${base}/api/me`, { method: 'DELETE', headers: { cookie: p.cookie, origin: base } }).catch(() => undefined); }
console.log(failed ? `\n${failed} check(s) failed.\n` : '\nAll checks passed.\n');
process.exit(failed ? 1 : 0);
