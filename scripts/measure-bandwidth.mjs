// Measures real bytes on the wire (server → one player) per game, over WebSocket.
// Usage: node scripts/measure-bandwidth.mjs http://localhost:4600 [seconds]
import { io } from 'socket.io-client';
const base = process.argv[2] ?? 'http://localhost:4600';
const secs = Number(process.argv[3] ?? 8);
async function player(name) {
  const r = await fetch(`${base}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ displayName: name, ageConfirmed: true }) });
  if (!r.ok) throw new Error(`guest ${r.status}`);
  const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const { user } = await r.json();
  const s = io(base, { transports: ['websocket'], extraHeaders: { cookie, origin: base }, forceNew: true, reconnection: false });
  await new Promise((ok, no) => { s.on('connect', ok); s.on('connect_error', no); });
  const p = { id: user.id, s, snap: null, count: 0, raw: 0, emit: (e, d = {}) => new Promise((ok) => s.emit(e, d, ok)) };
  s.on('room:state', (x) => { p.snap = x; p.count++; p.raw += JSON.stringify(x).length; });
  return p;
}
const bytes = (p) => p.s.io.engine.transport.ws._socket.bytesRead;
const act = (p, action) => p.emit('game:action', { actionId: Math.random().toString(36).slice(2), action });
for (const [game, n] of [['kabaddi', 2], ['kabaddi', 6], ['kho-kho', 6], ['lagori', 6], ['tic-tac-toe', 2], ['tambola', 4]]) {
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(await player(`P${i}`));
  const { data } = await ps[0].emit('room:create', { gameId: game, isPrivate: true });
  for (const p of ps.slice(1)) { await p.emit('room:join', { code: data.code }); await p.emit('room:ready', { ready: true }); }
  const st = await ps[0].emit('room:start');
  if (!st.ok) { console.log(game, st.error); continue; }
  ps[0].count = 0; ps[0].raw = 0; const b0 = bytes(ps[0]); const t0 = Date.now();
  while (Date.now() - t0 < secs * 1000) {
    if (game !== 'tambola' && game !== 'tic-tac-toe') for (const p of ps) void act(p, { type: 'input', dx: Math.round(Math.cos(Date.now() / 700 + ps.indexOf(p)) * 100) / 100, dy: Math.round(Math.sin(Date.now() / 700) * 100) / 100 });
    await new Promise((r) => setTimeout(r, 250));
  }
  const rate = (bytes(ps[0]) - b0) / ((Date.now() - t0) / 1000);
  console.log(`${game} (${n}p): ${(rate / 1024).toFixed(1)} KB/s per player → ${(rate * 3600 / 1e6).toFixed(0)} MB per player-hour → 5 GB lasts ${(5e9 / (rate * 3600)).toFixed(0)} player-hours; ${(ps[0].count / ((Date.now() - t0) / 1000)).toFixed(1)} updates/s, ${(ps[0].raw / 1024 / ((Date.now() - t0) / 1000)).toFixed(1)} KB/s before compression`);
  ps.forEach((p) => p.s.disconnect());
}
process.exit(0);
