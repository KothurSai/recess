/**
 * Plays every game from start to final screen in a real browser. The page shows the game to a
 * signed-in player while a second connection for the same player picks moves (using only what that
 * player can see). Run: E2E_BASE_URL=... npx tsx e2e/full-games.mts [gameId ...]
 */
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { chromium } from '@playwright/test';
import { io } from 'socket.io-client';
import { BOT_BRAINS, GAME_MODULES, consult, hasReplay, newSeat, seededRng, type RoomSnapshot } from '@recess/shared';
import { botWords } from '../../server/src/lib/dictionary.js';

const base = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const shots = process.env.SHOT_DIR ?? 'e2e-shots';
mkdirSync(shots, { recursive: true });
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(GAME_MODULES);
const LIMIT = 25 * 60_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox', '--mute-audio'] });

async function playOne(id: string, n: number) {
  const phone = n % 2 === 0;
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  const errors = new Set<string>();
  page.on('pageerror', (e) => errors.add(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.add(m.text()); });
  const name = `Full ${randomUUID().slice(0, 7)}`;
  const r = await page.request.post(`${base}/api/auth/register`, { data: { username: name.replace(' ', ''), displayName: name, email: `${randomUUID()}@example.com`, password: 'correct horse battery', ageConfirmed: true } });
  if (r.status() !== 201) throw new Error(`register ${r.status()} ${await r.text()}`);
  const me = ((await r.json()) as { user: { id: string } }).user.id;
  const cookie = (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  await page.goto(`${base}/home`);
  const s = io(base, { extraHeaders: { cookie, origin: base }, transports: ['websocket'] });
  await new Promise<void>((ok, no) => { s.on('connect', () => ok()); s.on('connect_error', no); });
  const emit = (e: string, d: unknown = {}) => s.timeout(8000).emitWithAck(e, d) as Promise<{ ok: boolean; error?: string; data?: { code: string } }>;
  let snap: RoomSnapshot | null = null;
  s.on('room:state', (x: RoomSnapshot) => { if (!snap || x.version >= snap.version) snap = x; });
  const seat = newSeat(me, 0.5);
  const rng = seededRng(n + 77);
  const refused = new Map<string, number>();
  const t0 = Date.now();
  const got = await emit('bot:play', { gameId: id });
  if (!got.ok) throw new Error(`bot:play ${got.error}`);
  await page.goto(`${base}/r/${got.data!.code}`);
  let moves = 0, sticking = 0, mid = false;
  while (Date.now() - t0 < LIMIT) {
    const cur = snap as RoomSnapshot | null;
    if (cur?.status === 'finished') break;
    if (cur?.game) {
      const now = Date.now();
      consult(seat, BOT_BRAINS[id]!, cur.game, now, rng, botWords);
      if (seat.due !== null && seat.due <= now) {
        const action = seat.action;
        seat.due = null; seat.action = null;
        if (action !== null) {
          const a = await emit('game:action', { actionId: randomUUID(), action }).catch(() => ({ ok: false, error: 'timeout' }));
          if (a.ok) { moves++; seat.fails = 0; } else { seat.fails++; refused.set(a.error ?? '?', (refused.get(a.error ?? '?') ?? 0) + 1); }
        }
      }
    }
    if (!mid && Date.now() - t0 > 20_000) { mid = true; await page.screenshot({ path: `${shots}/full-${id}-mid.png` }); }
    if (Math.random() < 0.01) sticking = Math.max(sticking, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    await sleep(60);
  }
  const done = (snap as RoomSnapshot | null)?.status === 'finished';
  // The last move plays out first: no result, no fireworks on top of it.
  let last = 'n/a';
  if (done) {
    const t = Date.now();
    const held = await page.locator('[data-finale]').waitFor({ timeout: 1500 }).then(() => true, () => false);
    const early = await page.getByText(/You won!|Good game!|It’s a draw!|Run complete!/).count();
    await sleep(1300);
    await page.screenshot({ path: `${shots}/full-${id}-last.png` });
    await page.locator('[data-finale]').waitFor({ state: 'detached', timeout: 12_000 }).catch(() => undefined);
    last = held && !early ? `${((Date.now() - t) / 1000).toFixed(1)}s` : 'SKIPPED';
  }
  const shown = done && (await page.getByText(/You won!|Good game!|It’s a draw!|Run complete!/).first().waitFor({ timeout: 8000 }).then(() => true, () => false));
  const reward = shown && (await page.getByText(/coins, \+\d+ XP/).first().waitFor({ timeout: 8000 }).then(() => true, () => false));
  await sleep(1200);
  await page.screenshot({ path: `${shots}/full-${id}-end.png` });
  // Then watch it again: every frame has to draw on the board without a live room behind it.
  let replay = 'none';
  if (shown && hasReplay(id)) {
    const matchId = (snap as RoomSnapshot | null)!.matchId;
    await page.goto(`${base}/replay/${matchId}`);
    const slider = page.getByRole('slider', { name: 'Move' });
    const last = await slider.waitFor({ timeout: 8000 }).then(async () => Number(await slider.getAttribute('max')), () => 0);
    for (let k = 1; k <= 12 && last; k++) {
      await slider.fill(String(Math.round((last * k) / 12)));
      await sleep(120);
      if (k === 6) await page.screenshot({ path: `${shots}/full-${id}-replay.png`, fullPage: true });
    }
    replay = last > 0 && (await page.getByText(`${last} of ${last}`).isVisible()) ? `${last} moves` : 'BROKEN';
    sticking = Math.max(sticking, await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  }
  const summary = (snap as RoomSnapshot | null)?.outcome?.summary ?? '';
  const ok = shown && last !== 'SKIPPED' && reward && !errors.size && sticking <= 1 && replay !== 'BROKEN';
  console.log(`${ok ? 'PASS' : 'FAIL'} ${id.padEnd(24)} ${phone ? 'phone ' : 'laptop'} ${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${String(moves).padStart(4)} moves  ${summary}  [last move: ${last}, replay: ${replay}]${refused.size ? `  refused: ${JSON.stringify([...refused])}` : ''}${errors.size ? `  ERRORS: ${[...errors].join(' | ')}` : ''}${!shown ? '  NO RESULT SCREEN' : !reward ? '  NO REWARD' : ''}${sticking > 1 ? `  overflow ${sticking}` : ''}`);
  s.disconnect();
  await ctx.close();
  return ok;
}

let i = 0, failed = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (i < ids.length) {
    const n = i++;
    await playOne(ids[n]!, n).then((ok) => { if (!ok) failed++; }, (e: Error) => { failed++; console.log(`FAIL ${ids[n]} ${e.message}`); });
  }
}));
await browser.close();
console.log(`${ids.length - failed} of ${ids.length} games played to the end`);
process.exit(failed ? 1 : 0);
