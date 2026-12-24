import { stickerUrl } from '@/components/Sticker';
import type { Cheer, Move } from './cheers';

/**
 * The celebration stage: fourteen choreographies drawn on one canvas. Each gets the game's own
 * props and lettering, so 32 games × 3 scenes never look alike. Runs about four seconds.
 */
interface Actor { img: HTMLImageElement; x: number; y: number; vx: number; vy: number; s: number; r: number; vr: number; born: number; life: number; kind?: number; a?: number }

const INK = '#17204a';
const CREAM = '#fff6e0';
const SHOW = ['#ffd23f', '#e2473f', '#2f63e6', '#1f9a6a', '#7450dd', '#f07b34'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;
const out3 = (k: number) => 1 - (1 - k) ** 3;
const back = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
const clamp = (k: number) => Math.max(0, Math.min(1, k));

export function perform(canvas: HTMLCanvasElement, cheer: Cheer, done: () => void): () => void {
  const x = canvas.getContext('2d')!;
  const dpr = Math.min(1.75, window.devicePixelRatio || 1);
  const W = (canvas.width = window.innerWidth * dpr);
  const H = (canvas.height = window.innerHeight * dpr);
  const U = Math.min(W, H * 1.1) / 100; // one unit of stage
  const imgs = cheer.props.map((p) => Object.assign(new Image(), { src: stickerUrl(p) }));
  const actors: Actor[] = [];
  const bits: { x: number; y: number; vx: number; vy: number; c: string; s: number; r: number; vr: number; born: number; life: number }[] = [];
  const add = (a: Partial<Actor>, t: number, i = Math.floor(Math.random() * imgs.length)) => actors.push({ img: imgs[i % imgs.length]!, x: 0, y: 0, vx: 0, vy: 0, s: 10 * U, r: 0, vr: 0, born: t, life: 4, ...a });
  const burst = (cx: number, cy: number, n: number, t: number, v = 60) => {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 7);
      const k = rnd(0.3, 1) * v * U;
      bits.push({ x: cx, y: cy, vx: Math.cos(a) * k, vy: Math.sin(a) * k - 15 * U, c: pick(SHOW), s: rnd(1, 2.4) * U, r: a, vr: rnd(-9, 9), born: t, life: rnd(1.1, 2.1) });
    }
  };
  const once = new Set<string>();
  const at = (id: string, when: number, t: number, fn: () => void) => {
    if (t >= when && !once.has(id)) once.add(id), fn();
  };
  let shake = 0;

  const scenes: Record<Move, (t: number, dt: number) => void> = {
    smash(t) {
      const k = clamp(t / 0.55);
      if (k < 1) {
        const s = (4 + 62 * k ** 4) * U;
        draw(imgs[0]!, W / 2 + Math.sin(k * 7) * 18 * U * (1 - k), H * 0.46 - (1 - k) * 22 * U, s, k * 11);
      }
      at('hit', 0.55, t, () => {
        shake = 1;
        burst(W / 2, H * 0.46, 70, t, 85);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28; add({ x: W / 2, y: H * 0.46, vx: Math.cos(a) * rnd(35, 75) * U, vy: Math.sin(a) * rnd(35, 75) * U - 20 * U, vr: rnd(-6, 6), s: rnd(8, 15) * U, kind: 1 }, t, i); }
      });
      if (t > 0.55 && t < 3) {
        // Cracks in the glass.
        x.save();
        x.globalAlpha = clamp((3 - t) / 0.8) * 0.9;
        x.strokeStyle = CREAM;
        x.lineWidth = 0.6 * U;
        for (let i = 0; i < 11; i++) {
          const a = (i / 11) * 6.28 + 0.3;
          x.beginPath();
          x.moveTo(W / 2, H * 0.46);
          for (let j = 1; j < 5; j++) x.lineTo(W / 2 + Math.cos(a + ((i * j * 37) % 10) / 34) * j * 14 * U * out3(clamp((t - 0.55) / 0.2)), H * 0.46 + Math.sin(a + ((i * j * 53) % 10) / 34) * j * 14 * U * out3(clamp((t - 0.55) / 0.2)));
          x.stroke();
        }
        x.restore();
      }
    },
    rain(t) { if (t < 2.2 && Math.random() < 0.5) add({ x: rnd(0, W), y: -10 * U, vy: rnd(10, 40) * U, vx: rnd(-6, 6) * U, vr: rnd(-3, 3), s: rnd(8, 15) * U, kind: 2 }, t); },
    orbit(t) {
      const n = 12;
      const grow = t < 2.6 ? back(clamp(t / 0.7)) : 1 + (t - 2.6) * 2.4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.28 + t * 1.5;
        const depth = Math.sin(a);
        draw(imgs[i % imgs.length]!, W / 2 + Math.cos(a) * 40 * U * grow, H * 0.45 + depth * 21 * U * grow, (11 + depth * 4) * U * clamp(t / 0.4), Math.sin(t * 3 + i) * 0.3, clamp((3.6 - t) / 0.7));
      }
      at('b', 2.6, t, () => burst(W / 2, H * 0.45, 60, t, 80));
    },
    stampede(t) {
      if (t < 2.6 && Math.random() < 0.42) { const y = rnd(0.2, 0.92); add({ x: -14 * U, y: y * H, vx: rnd(75, 130) * U, s: (8 + y * 10) * U, kind: 3, life: 3 }, t); }
      x.save();
      x.globalAlpha = 0.5 * clamp(t / 0.2) * clamp((3 - t) / 0.6);
      x.strokeStyle = CREAM;
      x.lineCap = 'round';
      for (let i = 0; i < 18; i++) { const p = (t * (1.1 + (i % 5) * 0.2) + i * 0.13) % 1.3; x.lineWidth = (0.4 + (i % 3) * 0.3) * U; x.beginPath(); x.moveTo((p - 0.25) * W, ((i * 61) % 100) / 100 * H); x.lineTo((p - 0.12) * W, ((i * 61) % 100) / 100 * H); x.stroke(); }
      x.restore();
      at('s', 0.05, t, () => (shake = 0.5));
    },
    cannons(t) {
      for (const [i, w] of [0, 0.45, 0.9, 1.35].entries()) at(`c${i}`, w, t, () => { for (const side of [0, 1]) { for (let j = 0; j < 7; j++) add({ x: side ? W : 0, y: H, vx: (side ? -1 : 1) * rnd(20, 75) * U, vy: -rnd(75, 130) * U, vr: rnd(-6, 6), s: rnd(8, 14) * U, kind: 1 }, t, j); burst(side ? W : 0, H, 18, t, 110); } });
    },
    vortex(t) {
      const n = 22;
      if (t < 1.35) for (let i = 0; i < n; i++) { const k = clamp((t - i * 0.016) / 1.2); const r = (1 - k ** 2) * 75 * U; const a = i * 0.9 + k * 9; draw(imgs[i % imgs.length]!, W / 2 + Math.cos(a) * r, H * 0.45 + Math.sin(a) * r * 0.75, (13 - k * 7) * U, a, clamp(k * 5)); }
      at('x', 1.3, t, () => { shake = 0.7; burst(W / 2, H * 0.45, 80, t, 90); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28; add({ x: W / 2, y: H * 0.45, vx: Math.cos(a) * 70 * U, vy: Math.sin(a) * 70 * U - 12 * U, vr: rnd(-7, 7), s: rnd(9, 14) * U, kind: 1 }, t, i); } });
    },
    tower(t) {
      const n = 7;
      const size = Math.min(13 * U, H / 11);
      const lean = t > 2.1 ? Math.min(1.5, (t - 2.1) ** 2 * 1.6) : Math.sin(t * 7) * 0.012;
      x.save();
      x.translate(W * 0.5, H * 0.97);
      x.rotate(lean);
      for (let i = 0; i < n; i++) { const k = clamp((t - i * 0.2) / 0.22); if (k > 0) { draw(imgs[i % imgs.length]!, Math.sin(i * 2.3) * 1.2 * U, -size * (i + 0.5) * 0.92 - (1 - k * k) * 60 * U, size * 1.12, Math.sin(i * 5) * 0.08, clamp((3.4 - t) / 0.5)); } at(`t${i}`, i * 0.2 + 0.2, t, () => (shake = 0.22)); }
      x.restore();
      at('fall', 2.85, t, () => { shake = 0.8; burst(W * 0.75, H * 0.85, 50, t, 70); });
    },
    wave(t) {
      const n = Math.ceil(W / (12 * U)) + 1;
      for (let row = 0; row < 3; row++) for (let i = 0; i < n; i++) { const p = Math.max(0, Math.sin(t * 5 - i * 0.55 - row * 0.4)); draw(imgs[(i + row) % imgs.length]!, (i + (row % 2) / 2) * 12 * U, H - (row * 9 - 2) * U - p * 17 * U + (1 - out3(clamp(t / 0.5))) * 40 * U + clamp((t - 3) / 0.6) * 60 * U, (13 - row) * U, p * 0.25); }
      if (t < 2.4 && Math.random() < 0.2) burst(rnd(0.1, 0.9) * W, H * rnd(0.1, 0.4), 12, t, 35);
    },
    stamp(t) {
      const n = 9;
      for (let i = 0; i < n; i++) { const w = 0.35 + i * 0.13; const k = clamp((t - w) / 0.16); if (k <= 0) continue; const a = (i / n) * 6.28 - 1.2; draw(imgs[i % imgs.length]!, W / 2 + Math.cos(a) * 41 * U, H * 0.45 + Math.sin(a) * 27 * U, (14 + (1 - k) * 26) * U, Math.sin(i * 9) * 0.5, k * clamp((3.4 - t) / 0.5)); at(`p${i}`, w + 0.14, t, () => { shake = 0.3; burst(W / 2 + Math.cos(a) * 41 * U, H * 0.45 + Math.sin(a) * 27 * U, 8, t, 32); }); }
    },
    curtain(t) {
      const open = out3(clamp((t - 0.35) / 1.1)) - out3(clamp((t - 2.9) / 0.7)) * 0;
      for (const side of [-1, 1]) {
        x.save();
        x.globalAlpha = clamp((3.3 - t) / 0.4);
        const w = W * 0.56 * (1 - open * 0.8);
        const x0 = side < 0 ? 0 : W - w;
        x.fillStyle = '#b3262e';
        x.fillRect(x0, 0, w, H);
        for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#d63b34' : '#8f1d27'; x.fillRect(x0 + (i * w) / 9, 0, w / 13, H); }
        x.fillStyle = '#ffd23f';
        x.fillRect(side < 0 ? w - U : W - w, 0, U, H);
        x.restore();
      }
      // A spotlight and flowers thrown on stage.
      const g = x.createRadialGradient(W / 2, H * 0.45, 5 * U, W / 2, H * 0.45, 55 * U);
      g.addColorStop(0, `rgba(255,246,200,${0.5 * open * clamp((3.4 - t) / 0.5)})`);
      g.addColorStop(1, 'rgba(255,246,200,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, W, H);
      if (t > 0.8 && t < 2.5 && Math.random() < 0.28) { const l = Math.random() < 0.5; add({ x: l ? 0 : W, y: H * 0.95, vx: (l ? 1 : -1) * rnd(20, 60) * U, vy: -rnd(60, 95) * U, vr: rnd(-5, 5), s: rnd(8, 13) * U, kind: 1 }, t); }
    },
    rocket(t) {
      const k = clamp(t / 0.95);
      const py = H * 1.05 - out3(k) * H * 0.75;
      if (k < 1) { draw(imgs[1 % imgs.length]!, W / 2 + Math.sin(k * 16) * 1.5 * U, py, 17 * U, Math.sin(k * 16) * 0.05); if (Math.random() < 0.9) bits.push({ x: W / 2 + rnd(-2, 2) * U, y: py + 9 * U, vx: rnd(-6, 6) * U, vy: rnd(20, 50) * U, c: pick(['#ffd23f', '#f07b34', '#fff6e0']), s: rnd(1.2, 3) * U, r: 0, vr: 3, born: t, life: 0.6 }); }
      for (const [i, w] of [0.95, 1.35, 1.75, 2.15].entries()) at(`r${i}`, w, t, () => { const [cx, cy] = [[0.5, 0.3], [0.22, 0.25], [0.78, 0.22], [0.5, 0.16]][i]!; shake = i ? 0.2 : 0.7; burst(cx! * W, cy! * H, 46, t, 70); for (let j = 0; j < 9; j++) { const a = (j / 9) * 6.28; add({ x: cx! * W, y: cy! * H, vx: Math.cos(a) * 45 * U, vy: Math.sin(a) * 45 * U, vr: rnd(-4, 4), s: rnd(7, 12) * U, kind: 1 }, t, j); } });
    },
    train(t) {
      const n = 14;
      for (let i = 0; i < n; i++) { const p = t * 0.52 - i * 0.052; if (p < -0.1 || p > 1.4) continue; const q = (d: number) => [d * 1.2 * W - 0.1 * W, H * 0.5 + Math.sin(d * 11) * H * 0.3] as const; const [ax, ay] = q(p); const [bx, by] = q(p + 0.01); draw(imgs[i % imgs.length]!, ax, ay, (i ? 13 : 18) * U, Math.atan2(by - ay, bx - ax) * 0.4); if (Math.random() < 0.05) burst(ax, ay, 4, t, 18); }
    },
    tumble(t) {
      const k = clamp(t / 1.05);
      const y = H * 0.44 - Math.abs(Math.cos(k * 3.14 * 1.5)) * (1 - k) * 55 * U - (1 - clamp(k * 3)) * 60 * U;
      const flip = Math.cos(k * 28 * (1 - k * 0.4));
      if (t < 1.6) { x.save(); x.translate(W / 2, y); x.scale(k < 1 ? Math.max(0.08, Math.abs(flip)) : 1, 1); draw(imgs[0]!, 0, 0, 40 * U * clamp((1.6 - t) / 0.3), (1 - k) * 5); x.restore(); }
      at('land', 1.05, t, () => { shake = 0.8; burst(W / 2, H * 0.44, 60, t, 75); });
      if (t > 1.1 && t < 2.3 && Math.random() < 0.35) add({ x: rnd(0, W), y: -8 * U, vy: rnd(25, 55) * U, vr: rnd(-6, 6), s: rnd(7, 12) * U, kind: 2 }, t);
    },
    bubbles(t) { if (t < 2.4 && Math.random() < 0.4) add({ x: rnd(0.05, 0.95) * W, y: H + 8 * U, vy: -rnd(28, 55) * U, s: rnd(9, 17) * U, kind: 4, a: rnd(0, 6), life: rnd(1.4, 2.6) }, t); },
  };

  function draw(img: HTMLImageElement, cx: number, cy: number, s: number, r = 0, alpha = 1) {
    if (!img.complete || !img.naturalWidth || alpha <= 0 || s <= 0) return;
    x.save();
    x.globalAlpha *= alpha;
    x.translate(cx, cy);
    x.rotate(r);
    x.drawImage(img, -s / 2, -s / 2, s, s);
    x.restore();
  }

  /** Painted lettering that slams in, letter by letter, on up to two lines. */
  const lines = (() => {
    const words = cheer.text.split(' ');
    if (cheer.text.length < 12 || words.length < 2) return [cheer.text];
    let best = 1;
    for (let i = 1; i < words.length; i++) if (Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length) < Math.abs(words.slice(0, best).join(' ').length - words.slice(best).join(' ').length)) best = i;
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  })();
  const lead = { smash: 0.55, vortex: 1.3, tumble: 1.05, rocket: 0.95, tower: 0.5, curtain: 0.7 }[cheer.move as string] ?? 0.15;
  const longest = Math.max(...lines.map((s) => s.length));
  const fs = Math.min((W * 0.92) / (longest * 0.56), 19 * U, H * 0.2);
  function letters(t: number) {
    if (t < lead) return;
    x.save();
    x.font = `${fs}px Shrikhand, serif`;
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    const fade = clamp((3.9 - t) / 0.45);
    x.globalAlpha = fade;
    x.translate(W / 2, H * 0.45);
    x.rotate(-0.045);
    lines.forEach((line, li) => {
      const total = x.measureText(line).width;
      let cx = -total / 2;
      const y = (li - (lines.length - 1) / 2) * fs * 1.04;
      const spots = [...line].map((ch) => { const w = x.measureText(ch).width; const p = cx + w / 2; cx += w; return [ch, p, w] as const; });
      for (const pass of [0, 1]) spots.forEach(([ch, p, w], i) => {
        const k = clamp((t - lead - (i + li * 5) * 0.025) / 0.26);
        if (k <= 0) return;
        const pop = back(k);
        x.save();
        x.translate(p, y + Math.sin(t * 5 + i * 0.6) * fs * 0.018 * k);
        x.scale(pop * (1 + (1 - k) * 0.9), pop * (1 + (1 - k) * 0.9));
        if (pass === 0) { x.strokeStyle = INK; x.lineWidth = fs * 0.24; x.strokeText(ch, -w / 2, fs * 0.055); x.strokeText(ch, -w / 2, 0); }
        else { x.fillStyle = li % 2 ? '#ffd23f' : CREAM; x.fillText(ch, -w / 2, 0); }
        x.restore();
      });
    });
    x.restore();
  }

  let raf = 0;
  let start = 0;
  let last = 0;
  const frame = (now: number) => {
    if (!start) start = last = now;
    const t = (now - start) / 1000;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
    // The room dims so the show reads over any board.
    x.fillStyle = `rgba(17,22,52,${0.5 * clamp(t / 0.25) * clamp((3.9 - t) / 0.5)})`;
    x.fillRect(0, 0, W, H);
    if (shake > 0.01) { x.translate(rnd(-1, 1) * shake * 2.4 * U, rnd(-1, 1) * shake * 2.4 * U); shake *= 0.86; }
    scenes[cheer.move](t, dt);
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]!;
      const age = t - b.born;
      if (age > b.life) { bits.splice(i, 1); continue; }
      b.vy += 95 * U * dt; b.vx *= 0.985; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      x.save(); x.globalAlpha = clamp((b.life - age) * 3); x.translate(b.x, b.y); x.rotate(b.r); x.fillStyle = b.c; x.fillRect(-b.s, -b.s / 2, b.s * 2, b.s); x.restore();
    }
    for (let i = actors.length - 1; i >= 0; i--) {
      const a = actors[i]!;
      const age = t - a.born;
      if (age > a.life || a.y > H + 30 * U || a.x > W + 30 * U) { actors.splice(i, 1); continue; }
      if (a.kind === 1 || a.kind === 2) a.vy += 95 * U * dt;
      if (a.kind === 2 && a.y > H - a.s * 0.4 && a.vy > 0) { a.vy *= -0.55; a.vx += rnd(-12, 12) * U; a.y = H - a.s * 0.4; }
      a.x += a.vx * dt; a.y += a.vy * dt; a.r += a.vr * dt;
      const hop = a.kind === 3 ? -Math.abs(Math.sin(t * 13 + a.born * 9)) * 4 * U : 0;
      const sway = a.kind === 4 ? Math.sin(t * 3 + (a.a ?? 0)) * 4 * U : 0;
      if (a.kind === 4 && age > a.life - 0.12) { burst(a.x + sway, a.y, 5, t, 25); actors.splice(i, 1); continue; }
      draw(a.img, a.x + sway, a.y + hop, a.s, a.r + (a.kind === 3 ? Math.sin(t * 13 + a.born * 9) * 0.15 : 0), clamp((3.9 - t) / 0.5));
    }
    letters(t);
    if (t < 4) raf = requestAnimationFrame(frame);
    else { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); done(); }
  };
  let stopped = false;
  void Promise.race([Promise.all([document.fonts.load('40px Shrikhand'), ...imgs.map((i) => i.decode().catch(() => undefined))]), new Promise((r) => setTimeout(r, 900))]).then(() => { if (!stopped) raf = requestAnimationFrame(frame); });
  return () => { stopped = true; cancelAnimationFrame(raf); };
}
