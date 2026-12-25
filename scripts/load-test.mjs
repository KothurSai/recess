// How many players a server copes with. Only point it at a copy of your own, never the live site.
//   node scripts/load-test.mjs http://localhost:4600 turns|arena 20,50,100
import { io } from 'socket.io-client';
const [base, mode, list] = process.argv.slice(2);
if (!/^http:\/\/(localhost|127\.)/.test(base ?? '')) { console.error('Local copies only'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const all = [];
async function player() {
  const r = await fetch(`${base}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ displayName: 'L' + Math.random().toString(36).slice(2, 12), ageConfirmed: true }) });
  if (!r.ok) throw new Error(`guest ${r.status}`);
  const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const p = { id: (await r.json()).user.id, snap: null, count: 0 };
  p.s = io(base, { transports: ['websocket'], extraHeaders: { cookie, origin: base }, forceNew: true, reconnection: false, timeout: 60000 });
  await new Promise((ok, no) => { p.s.on('connect', ok); p.s.on('connect_error', no); });
  p.s.on('room:state', (x) => { p.snap = x; p.count++; });
  p.emit = (e, d = {}) => p.s.timeout(30000).emitWithAck(e, d).catch(() => ({ ok: false, error: 'timeout' }));
  all.push(p);
  return p;
}
const bytes = (p) => p.s.io.engine.transport.ws._socket.bytesRead;
async function room(game, n) {
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(await player());
  const c = await ps[0].emit('room:create', { gameId: game, isPrivate: true });
  for (const p of ps.slice(1)) { await p.emit('room:join', { code: c.data.code }); await p.emit('room:ready', { ready: true }); }
  const s = await ps[0].emit('room:start');
  if (!s.ok) throw new Error(s.error);
  return ps;
}
const errs = {}; const lat = []; let bad = 0, moves = 0, running = true;
async function turns(ps) {
  await sleep(Math.random() * 4000);
  while (running) {
    const g = ps[0].snap;
    if (g?.status === 'finished') { for (const p of ps) await p.emit('room:rematch', { vote: true }); await sleep(1500); continue; }
    const p = ps.find((x) => g?.activePlayers?.includes(x.id));
    if (p) {
      const t = performance.now();
      const r = await p.emit('game:action', { actionId: crypto.randomUUID(), action: { type: 'drop', col: Math.floor(Math.random() * 7) } });
      if (r.ok) { lat.push(performance.now() - t); moves++; } else errs[r.error] = (errs[r.error] ?? 0) + 1; if (r.error === 'timeout') bad++;
    }
    await sleep(3000 + Math.random() * 2000); // a person thinking
  }
}
async function arena(ps) {
  while (running) { for (const p of ps) void p.emit('game:action', { actionId: crypto.randomUUID(), action: { type: 'input', dx: Math.random() * 2 - 1, dy: Math.random() * 2 - 1 } }); await sleep(300); }
}
const size = mode === 'arena' ? 6 : 2;
for (const n of list.split(',').map(Number)) {
  while (all.length < n) { const ps = await room(mode === 'arena' ? 'kabaddi' : 'connect-four', size); void (mode === 'arena' ? arena(ps) : turns(ps)); }
  await sleep(8000);
  lat.length = 0; moves = 0; bad = 0; all.forEach((p) => (p.count = 0));
  const b0 = all.reduce((a, p) => a + bytes(p), 0); const t0 = Date.now();
  await sleep(20000);
  const sec = (Date.now() - t0) / 1000, l = [...lat].sort((a, b) => a - b), kb = (all.reduce((a, p) => a + bytes(p), 0) - b0) / 1024 / sec / all.length;
  const upd = all.reduce((a, p) => a + p.count, 0) / all.length / sec;
  const h0 = performance.now(); await fetch(`${base}/api/games`).catch(() => 0); const page = performance.now() - h0;
  console.log(JSON.stringify({ players: all.length, ...(mode === 'arena' ? { updatesPerSec: +upd.toFixed(1) } : { moveMsMedian: Math.round(l[l.length >> 1] ?? 0), moveMs95: Math.round(l[Math.floor(l.length * 0.95)] ?? 0), moves, timeouts: bad, errs: JSON.stringify(errs) }), kbPerSecEach: +kb.toFixed(2), mbPerPlayerHour: +(kb * 3600 / 1024).toFixed(1), requestMs: Math.round(page) }));
}
process.exit(0);
