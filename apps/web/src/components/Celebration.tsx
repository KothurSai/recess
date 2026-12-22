import { useEffect, useRef } from 'react';

/**
 * Full-screen win celebration drawn on a canvas. Styles match the shop's celebration items;
 * "sparkles" is the free default every winner gets. Skipped entirely for reduced motion.
 */
export type CelebrationStyle = 'sparkles' | 'confetti' | 'fireworks' | 'emoji' | 'chalk' | 'crown';

interface P { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; spin: number; rot: number; glyph?: string; kind: 'rect' | 'dot' | 'glyph' | 'puff' }

const COLORS = ['#ef6461', '#4f7cff', '#3fae7a', '#f5c842', '#8c6cf0', '#f2894a'];
const GOLD = ['#f5d77a', '#e8b923', '#c99a2e', '#fff4c2'];

export function Celebration({ style, play, label }: { style: CelebrationStyle; play: unknown; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!play || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = (c.width = window.innerWidth * dpr);
    const H = (c.height = window.innerHeight * dpr);
    const ps: P[] = [];
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!;
    const add = (p: Partial<P> & Pick<P, 'x' | 'y'>) => ps.push({ vx: 0, vy: 0, life: 0, max: 120, size: 8 * dpr, color: pick(COLORS), spin: 0, rot: 0, kind: 'rect', ...p });

    const burst = (x: number, y: number, n: number, colors: string[], speed = 7) => {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, Math.PI * 2);
        const v = rnd(speed * 0.4, speed) * dpr;
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, kind: 'dot', size: rnd(2, 4) * dpr, color: pick(colors), max: rnd(50, 90) });
      }
    };
    let t = 0;
    const spawn = () => {
      switch (style) {
        case 'sparkles':
          if (t === 0) for (let i = 0; i < 26; i++) add({ x: W / 2, y: H * 0.42, vx: rnd(-9, 9) * dpr, vy: rnd(-12, -3) * dpr, kind: 'glyph', glyph: pick(['✦', '✧', '★']), size: rnd(16, 30) * dpr, color: pick(GOLD), max: 90, spin: rnd(-0.1, 0.1) });
          break;
        case 'confetti':
          if (t < 70) for (let i = 0; i < 6; i++) add({ x: rnd(0, W), y: -20, vx: rnd(-2, 2) * dpr, vy: rnd(3, 7) * dpr, size: rnd(6, 12) * dpr, spin: rnd(-0.3, 0.3), max: 200 });
          break;
        case 'fireworks':
          if (t % 18 === 0 && t < 110) burst(rnd(W * 0.15, W * 0.85), rnd(H * 0.15, H * 0.5), 70, [pick(COLORS), pick(COLORS), '#ffffff'], 9);
          break;
        case 'emoji':
          if (t < 80 && t % 2 === 0) add({ x: rnd(0, W), y: -40, vx: rnd(-1, 1) * dpr, vy: rnd(4, 8) * dpr, kind: 'glyph', glyph: pick(['🎉', '🥳', '🏆', '✨', '🔥', '👑', '🎊']), size: rnd(26, 42) * dpr, max: 220, spin: rnd(-0.05, 0.05) });
          break;
        case 'chalk':
          if (t < 40) for (let i = 0; i < 4; i++) add({ x: rnd(W * 0.2, W * 0.8), y: rnd(H * 0.25, H * 0.6), vx: rnd(-1, 1) * dpr, vy: rnd(-1.5, 0) * dpr, kind: 'puff', size: rnd(20, 50) * dpr, color: '#ffffff', max: 110 });
          break;
        case 'crown':
          if (t === 0) add({ x: W / 2, y: -80 * dpr, vx: 0, vy: 9 * dpr, kind: 'glyph', glyph: '👑', size: 120 * dpr, max: 200, color: '#fff' });
          if (t > 20 && t < 90) for (let i = 0; i < 4; i++) add({ x: rnd(0, W), y: -20, vx: rnd(-2, 2) * dpr, vy: rnd(3, 7) * dpr, size: rnd(6, 12) * dpr, color: pick(GOLD), spin: rnd(-0.3, 0.3), max: 200 });
          break;
      }
    };

    let raf = 0;
    const frame = () => {
      spawn();
      t++;
      ctx.clearRect(0, 0, W, H);
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]!;
        p.life++;
        p.x += p.vx;
        p.y += p.vy;
        if (p.kind === 'dot') {
          p.vy += 0.12 * dpr;
          p.vx *= 0.98;
        } else if (p.kind === 'glyph' && style === 'crown' && p.glyph === '👑') {
          // The crown drops in and settles above the middle.
          if (p.y > H * 0.3) {
            p.vy = 0;
            p.y = H * 0.3;
          }
        } else if (p.kind === 'puff') {
          p.size *= 1.01;
        } else {
          p.vy += (p.kind === 'glyph' ? 0.18 : 0.05) * dpr;
          p.vx += Math.sin((p.life + i) / 12) * 0.05 * dpr;
        }
        p.rot += p.spin;
        const fade = Math.max(0, 1 - p.life / p.max);
        if (fade <= 0 || p.y > H + 60) {
          ps.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.kind === 'puff' ? fade * 0.35 : Math.min(1, fade * 1.5);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.kind === 'rect') {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else if (p.kind === 'dot' || p.kind === 'puff') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.font = `${p.size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = p.color;
          ctx.fillText(p.glyph!, 0, 0);
        }
        ctx.restore();
      }
      if (style === 'chalk' && t < 150) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t / 25) * Math.max(0, 1 - Math.max(0, t - 110) / 40);
        ctx.font = `700 ${64 * dpr}px Caveat, cursive`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1f3a33';
        ctx.lineWidth = 6 * dpr;
        const text = label ? `${label} wins!` : 'Winner!';
        ctx.strokeText(text, W / 2, H * 0.4);
        ctx.fillText(text, W / 2, H * 0.4);
        ctx.restore();
      }
      if (ps.length || t < 40) raf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, W, H);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [play, style, label]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-50 size-full" aria-hidden />;
}
