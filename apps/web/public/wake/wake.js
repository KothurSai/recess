/*
 * The waiting room. The free server sleeps when nobody has played for 15 minutes and needs about a minute to
 * wake up. This page wakes it, shows how long is left, and gives you a game meanwhile.
 * It works in two places: on its own always-on address, and from the browser's cache on the game's address (sw.js).
 */
(() => {
  const $ = (id) => document.getElementById(id);
  const app = document.querySelector('meta[name="recess-app"]').content;
  // Same address as the game: talk to it directly. Otherwise use the address in the page.
  const base = location.pathname.startsWith('/wake/') ? '' : app;
  const asked = new URLSearchParams(location.search).get('to') || '/';
  // Only ever forward inside the game's own site.
  const to = /^\/(?![/\\])[^\\]*$/.test(asked) ? asked : '/';
  const target = (base || location.origin) + to;
  const keep = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };

  // ── Waking the server ──────────────────────────────────────────────────────
  const began = Date.now();
  const USUAL = 60; // seconds
  let open = false;
  $('enter').href = target;

  async function awake() {
    const stop = new AbortController();
    const t = setTimeout(() => stop.abort(), 20000);
    try {
      const r = await fetch(base + '/api/health', { cache: 'no-store', signal: stop.signal });
      return r.ok && (await r.json()).ok === true;
    } catch {
      return false; // still asleep, or the host's own “starting” page
    } finally {
      clearTimeout(t);
    }
  }
  async function enter() {
    // Tell sw.js the server has just answered, so it doesn't send us back here.
    try { if (!base) await (await caches.open('recess-wake')).put('/wake/awake-at', new Response(String(Date.now()))); } catch { /* no cache */ }
    location.replace(target);
  }
  $('enter').addEventListener('click', (e) => { e.preventDefault(); void enter(); });

  (async () => {
    for (;;) {
      if (await awake()) break;
      await new Promise((r) => setTimeout(r, 2500));
    }
    open = true;
    if (document.body.classList.contains('quiet') || !game.busy()) return enter();
    // Mid-run: let them finish. The button is there if they'd rather go now.
    document.body.classList.add('open');
    $('say').textContent = 'Recess is open!';
    $('sub').textContent = 'Finish your run, or go straight in.';
    $('clock').textContent = '';
    $('fill').style.width = '100%';
    $('enter').hidden = false;
  })();

  function tick() {
    if (open) return;
    const s = (Date.now() - began) / 1000;
    const left = Math.ceil(USUAL - s);
    // Never claims to be done: past the usual time it creeps instead of finishing.
    const pct = s < USUAL ? (s / USUAL) * 90 : 90 + 9 * (1 - Math.exp(-(s - USUAL) / 40));
    $('fill').style.width = pct + '%';
    $('fill').parentElement.setAttribute('aria-valuenow', String(Math.round(pct)));
    $('clock').textContent = left > 0 ? `${left}s` : 'Any second';
    if (!navigator.onLine) { $('say').textContent = 'You’re offline'; $('sub').textContent = 'We’ll carry on when your internet is back.'; }
    else if (s > 180) { $('say').textContent = 'Taking longer than usual'; $('sub').textContent = 'Still trying. You can leave this open, or come back in a few minutes.'; }
    else { $('say').textContent = left > 0 ? 'Opening the gate' : 'Nearly there'; }
  }
  setInterval(tick, 500);
  tick();
  setTimeout(() => { if (!open) { document.body.classList.remove('quiet'); game.size(); } }, 1400);

  // ── Sneak out ──────────────────────────────────────────────────────────────
  const game = (() => {
    const c = $('stage'), x = c.getContext('2d');
    const W = 360, H = 300, FLOOR = 236, START = 44, DOOR = 306;
    const INK = '#17204a', CREAM = '#fff6e0', YELLOW = '#ffd83f', RED = '#e2463c', GREEN = '#1f8a5b', SKIN = '#b9743f', DARK = '#7a4522';
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let hold = false, px = START, walk = 0, n = 0, best = Number(keep.get('recess:sneak')) || 0;
    /** write → turning → watch → write…, plus the two endings: caught, out */
    let mode = 'write', until = 0, started = false, shake = 0, grace = 0, words = '', wordsTill = 0, leaving = false;
    $('best').textContent = best;

    const rnd = (a, b) => a + Math.random() * (b - a);
    const now = () => performance.now();
    const go = (m, ms) => { mode = m; until = now() + ms; };
    const shout = (t, ms = 1100) => { words = t; wordsTill = now() + ms; };
    const writeFor = () => rnd(Math.max(700, 1500 - n * 90), Math.max(1500, 3300 - n * 170));

    function size() {
      const r = c.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1);
      if (!r.width) return;
      c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
    }
    addEventListener('resize', size);

    function step(dt) {
      const t = now();
      if (t > until) {
        if (mode === 'write') go('turning', Math.max(330, 620 - n * 28));
        else if (mode === 'turning') { go('watch', rnd(700, 1500)); grace = t + 140; }
        else if (mode === 'watch') go('write', writeFor());
        else if (mode === 'caught') { px = START; n = 0; $('now').textContent = 0; started = false; go('write', 1800); if (open) return leave(); }
        else if (mode === 'out') { px = START; go('write', writeFor()); if (open) return leave(); }
      }
      const moving = hold && (mode === 'write' || mode === 'turning' || mode === 'watch');
      if (moving) {
        started = true;
        px += dt * (50 + n * 1.5);
        walk += dt * 11;
        if (mode === 'watch' && t > grace) {
          go('caught', 1500);
          shake = calm ? 0 : 1;
          shout(['Back to your seat!', 'And where are you going?', 'I saw that!'][Math.floor(Math.random() * 3)], 1500);
          navigator.vibrate && navigator.vibrate(120);
          hold = false;
        } else if (px >= DOOR) {
          n++;
          $('now').textContent = n;
          if (n > best) { best = n; keep.set('recess:sneak', String(best)); $('best').textContent = best; }
          go('out', 900);
          shout(['Freedom!', 'Recess!', 'Out!', 'Run!'][n % 4], 900);
          hold = false;
        }
      }
      shake = Math.max(0, shake - dt * 2.5);
    }
    function leave() { if (!leaving) { leaving = true; void enter(); } }

    // Drawing: flat shapes with an ink outline, like the rest of Recess.
    const box = (a, b, w, h, r, f, s = 3) => { x.beginPath(); x.roundRect(a, b, w, h, r); x.fillStyle = f; x.fill(); if (s) { x.lineWidth = s; x.strokeStyle = INK; x.stroke(); } };
    const dot = (a, b, r, f, s = 3) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = f; x.fill(); if (s) { x.lineWidth = s; x.strokeStyle = INK; x.stroke(); } };
    const line = (p, w, f) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.lineWidth = w; x.strokeStyle = f; x.lineCap = x.lineJoin = 'round'; x.stroke(); };

    function room(t) {
      x.fillStyle = '#f6e3b8'; x.fillRect(0, 0, W, H);
      x.fillStyle = '#d99a5b'; x.fillRect(-200, FLOOR - 34, W + 400, H);
      line([[-200, FLOOR - 34], [W + 200, FLOOR - 34]], 3, INK);
      // Board
      box(24, 22, 216, 112, 8, '#8a5a2b'); box(32, 30, 200, 96, 4, '#1f5a47');
      x.fillStyle = '#e9f3ec'; x.font = '600 15px Text, sans-serif'; x.textAlign = 'left';
      const lesson = ['7 × 8 = 56', 'a² + b² = c²', 'H₂O', 'i before e'][n % 4];
      x.fillText(lesson, 46, 56);
      const scribble = mode === 'write' ? (t / 260) % 9 : 9;
      for (let i = 0; i < scribble; i++) line([[48 + i * 9, 80 + (i % 2) * 5], [55 + i * 9, 85 - (i % 2) * 5]], 2, '#cfe3d8');
      // Clock
      dot(268, 40, 16, CREAM); line([[268, 40], [268, 30]], 2.5, INK); const a = t / 1400; line([[268, 40], [268 + Math.cos(a) * 11, 40 + Math.sin(a) * 11]], 2, RED);
      // Door, wide open to the playground
      box(292, 78, 56, FLOOR - 78 - 2, 6, '#8a5a2b'); box(299, 86, 42, FLOOR - 88, 3, '#8fd0ff', 2.5);
      dot(328, 104, 8, YELLOW, 0); x.fillStyle = '#58b368'; x.fillRect(300.5, FLOOR - 42, 39, 39);
      x.fillStyle = INK; x.font = '400 13px Lettering, serif'; x.textAlign = 'center'; box(290, 56, 60, 19, 6, YELLOW, 2.5); x.fillStyle = INK; x.fillText('Recess', 320, 70.5);
    }
    function teacher(t) {
      const cx = 176, by = FLOOR - 22, away = mode === 'write' || mode === 'out';
      const look = mode === 'turning' ? 0.5 : away ? 0 : 1;
      x.save(); x.translate(cx, by);
      line([[-7, 0], [-7, -14]], 5, DARK); line([[7, 0], [7, -14]], 5, DARK);
      x.beginPath(); x.moveTo(-20, -10); x.lineTo(-13, -62); x.quadraticCurveTo(0, -70, 13, -62); x.lineTo(20, -10); x.closePath(); x.fillStyle = '#8f3fb5'; x.fill(); x.lineWidth = 3; x.strokeStyle = INK; x.stroke();
      line([[-12, -58], [15, -14]], 5, YELLOW);
      const up = away ? Math.sin(t / 110) * 4 : 0;
      if (away) line([[12, -56], [27, -72 + up], [31, -88 + up]], 7, SKIN);
      else { line([[12, -56], [26, -42], [13, -34]], 7, SKIN); line([[-12, -56], [-26, -42], [-13, -34]], 7, SKIN); }
      dot(0, -82, 16, look ? SKIN : '#2a1a12');
      dot(look ? 0 : 0, look ? -101 : -98, 7, '#2a1a12');
      if (look) {
        x.beginPath(); x.arc(0, -84, 16, Math.PI, 0); x.quadraticCurveTo(0, -96, -16, -84); x.fillStyle = '#2a1a12'; x.fill();
        const o = look < 1 ? 5 : 0;
        for (const s of [-6, 6]) { dot(s + o, -80, 5, '#fff', 2); dot(s + o + 1, -79, 1.8, INK, 0); }
        if (look === 1) { line([[-11, -89], [-3, -86]], 2.5, INK); line([[11, -89], [3, -86]], 2.5, INK); line([[-4, -70], [4, -70]], 2.5, INK); }
        else dot(5, -70, 2.4, INK, 0);
      }
      x.restore();
      if (mode === 'turning') { x.font = '400 30px Lettering, serif'; x.textAlign = 'center'; x.lineWidth = 7; x.strokeStyle = INK; x.strokeText('!', cx + 32, by - 98); x.fillStyle = YELLOW; x.fillText('!', cx + 32, by - 98); }
    }
    function kid(t) {
      const go2 = hold && mode !== 'caught' && mode !== 'out', out = mode === 'out';
      const bob = go2 ? Math.abs(Math.sin(walk)) * 3 : 0, hop = out && !calm ? Math.abs(Math.sin(t / 90)) * 12 : 0;
      x.save(); x.translate(px, FLOOR + 14 - hop); x.scale(1.12, 1.12);
      x.beginPath(); x.ellipse(0, 2 + hop, 15, 4, 0, 0, 7); x.fillStyle = 'rgba(23,32,74,.22)'; x.fill();
      const k = go2 || out ? Math.sin(walk + (out ? t / 60 : 0)) * 8 : 0;
      line([[-3, -16], [-3 + k, 0]], 5, DARK); line([[3, -16], [3 - k, 0]], 5, DARK);
      x.translate(0, -bob);
      box(-17, -40, 11, 21, 5, RED, 2.5); box(-10, -40, 20, 25, 7, '#fff', 2.5); box(-10, -22, 20, 9, 3, '#2f63e6', 2.5);
      if (out) { line([[8, -36], [17, -50]], 5, SKIN); line([[-8, -36], [-16, -50]], 5, SKIN); }
      else if (go2) { line([[7, -33], [15, -37]], 5, SKIN); line([[7, -29], [14, -31]], 5, SKIN); }
      else line([[6, -34], [9, -22]], 5, SKIN);
      dot(1, -52, 13, SKIN, 2.5);
      x.beginPath(); x.arc(1, -53, 13, Math.PI * 0.95, Math.PI * 1.95); x.quadraticCurveTo(4, -58, -12, -50); x.fillStyle = '#2a1a12'; x.fill();
      const frozen = !go2 && started && mode === 'watch';
      dot(6, -51, frozen ? 2.8 : 2, INK, 0); dot(11, -51, frozen ? 2.2 : 1.6, INK, 0);
      if (out) { x.beginPath(); x.arc(8, -46, 3.5, 0, Math.PI); x.fillStyle = INK; x.fill(); } else line([[6, -45], [10, -45]], 2, INK);
      x.restore();
    }
    function speech(t) {
      if (t > wordsTill) return;
      const mine = mode === 'out';
      x.font = mine ? '400 26px Lettering, serif' : '700 15px Text, sans-serif'; x.textAlign = 'center';
      if (mine) { x.lineWidth = 8; x.lineJoin = 'round'; x.strokeStyle = INK; x.strokeText(words, 180, 172); x.fillStyle = YELLOW; x.fillText(words, 180, 172); return; }
      const w = x.measureText(words).width + 24; box(176 - w / 2, 66, w, 30, 12, '#fff', 3); x.fillStyle = INK; x.fillText(words, 176, 86);
    }

    let last = now();
    (function frame() {
      requestAnimationFrame(frame);
      const t = now(), dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (document.body.classList.contains('quiet')) return;
      step(dt);
      if (!c.width) size();
      const k = Math.min(c.width / W, c.height / H);
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#f6e3b8'; x.fillRect(0, 0, c.width, c.height);
      x.setTransform(k, 0, 0, k, (c.width - W * k) / 2 + Math.sin(t / 18) * shake * 6 * k, 0);
      room(t); teacher(t); kid(t); speech(t);
      if (!started && mode !== 'caught') { x.font = '700 16px Text, sans-serif'; x.textAlign = 'center'; const p = calm ? 0 : Math.sin(t / 260) * 2; box(100, 160 + p, 160, 32, 12, YELLOW, 3); x.fillStyle = INK; x.fillText('Hold to tiptoe', 180, 181.5 + p); }
    })();
    go('write', 2600);

    const down = (e) => { e.preventDefault(); if (mode !== 'caught' && mode !== 'out') hold = true; };
    const up = () => { hold = false; };
    c.addEventListener('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch { /* fine */ } down(e); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(ev, up);
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    const key = (e) => e.code === 'Space' || e.code === 'ArrowRight';
    addEventListener('keydown', (e) => { if (key(e) && e.target !== $('enter')) { e.preventDefault(); if (!e.repeat) down(e); } });
    addEventListener('keyup', (e) => { if (key(e)) up(); });
    addEventListener('blur', up);
    return { size, busy: () => started };
  })();
})();
