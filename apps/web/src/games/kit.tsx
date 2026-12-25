import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { shopItem, type RoomSnapshot } from '@recess/shared';
import { Button } from '@/components/ui';
import { reducedMotion } from '@/lib/motion';
import { play } from '@/lib/sound';

// ── Dice ─────────────────────────────────────────────────────────────────────

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

const DICE_SKINS: Record<string, { face: string; edge: string; pip: string; glow?: string }> = {
  classic: { face: 'var(--paper-2)', edge: 'currentColor', pip: 'currentColor' },
  gold: { face: 'url(#die-gold)', edge: '#8a6508', pip: '#6b4e05' },
  wood: { face: 'url(#die-wood)', edge: '#5a3a1e', pip: '#3b2512' },
  neon: { face: '#10131f', edge: '#31e7ff', pip: '#31e7ff', glow: 'drop-shadow(0 0 4px #31e7ff)' },
  galaxy: { face: 'url(#die-galaxy)', edge: '#2a1b55', pip: '#ffffff', glow: 'drop-shadow(0 0 3px #b9a7ff)' },
};

/** A die face. `rollKey` changes trigger a short tumble animation. `skin` is a dice item's look. */
export function Die({ value, rollKey, size = 72, className, skin }: { value: number | null; rollKey?: unknown; size?: number; className?: string; skin?: string | null }) {
  const k = DICE_SKINS[skin ?? 'classic'] ?? DICE_SKINS.classic!;
  return (
    <motion.svg
      key={String(rollKey ?? value)}
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={clsx('shrink-0 text-ink', className)}
      initial={{ rotate: -200, scale: 0.6 }}
      animate={{ rotate: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 220, damping: 14 }}
      role="img"
      aria-label={value ? `Die showing ${value}` : 'Die'}
    >
      <defs>
        <linearGradient id="die-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff4c2" /><stop offset=".5" stopColor="#f5c842" /><stop offset="1" stopColor="#c99a2e" /></linearGradient>
        <linearGradient id="die-wood" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stopColor="#d9a877" /><stop offset=".45" stopColor="#c08a58" /><stop offset=".55" stopColor="#d2a06d" /><stop offset="1" stopColor="#b07a49" /></linearGradient>
        <radialGradient id="die-galaxy" cx=".3" cy=".3" r=".9"><stop offset="0" stopColor="#6a4cd6" /><stop offset=".6" stopColor="#2a1b55" /><stop offset="1" stopColor="#120b2b" /></radialGradient>
      </defs>
      <rect x="6" y="6" width="88" height="88" rx="20" fill={k.face} stroke={k.edge} strokeWidth="5" />
      {skin === 'galaxy' && [[24, 70], [78, 30], [60, 82], [30, 22]].map(([x, y], i) => <circle key={`s${i}`} cx={x} cy={y} r="1.6" fill="#fff" opacity=".7" />)}
      <g style={k.glow ? { filter: k.glow } : undefined}>
        {value ? PIPS[value]!.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="8.5" fill={k.pip} />) : <text x="50" y="64" textAnchor="middle" fontSize="40" fontFamily="var(--font-hand)" fill={k.pip}>?</text>}
      </g>
    </motion.svg>
  );
}

// ── Walking tokens ───────────────────────────────────────────────────────────

/**
 * Walk a token along its path one step at a time instead of flying straight to the end.
 * `route(from, to)` lists the stops; returns the stop to draw now.
 */
export function useWalk<T extends number>(target: T, route: (from: T, to: T) => T[], stepMs = 130): { at: T; walking: boolean } {
  const [at, setAt] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    if (target === cur.current) return;
    if (reducedMotion()) {
      cur.current = target;
      return setAt(target);
    }
    const stops = route(cur.current, target);
    let i = 0;
    const tick = () => {
      const next = stops[i++] ?? target;
      cur.current = next;
      setAt(next);
      if (i >= stops.length) clearInterval(t);
      else if (i > 1) play('tap');
    };
    const t = setInterval(tick, stepMs);
    tick();
    return () => {
      clearInterval(t);
      // Interrupted by the next move: carry on from where it should have ended.
      cur.current = target;
    };
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps
  return { at, walking: at !== target };
}

/** A whole player name under a token: long ones go on two lines, and the letters shrink to fit. */
export function TokenName({ name, y, size, width = 118 }: { name: string; y: number; size: number; width?: number }) {
  const letters = Array.from(name);
  let lines = [name];
  if (letters.length > 11) {
    // Break at the space nearest the middle, or in the middle when there isn't one.
    const mid = letters.length / 2;
    const gaps = letters.flatMap((c, i) => (c === ' ' ? [i] : [])).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    const at = gaps[0] ?? Math.ceil(mid);
    lines = [letters.slice(0, at).join(''), letters.slice(gaps.length ? at + 1 : at).join('')];
  }
  const longest = Math.max(...lines.map((l) => Array.from(l).length));
  const fs = Math.min(size, width / (longest * 0.56));
  return (
    <text textAnchor="middle" fontSize={fs} fontWeight="700" fill="#1e2b5c" stroke="#fff" strokeOpacity=".55" strokeWidth={fs * 0.16} paintOrder="stroke" strokeLinejoin="round">
      {lines.map((l, i) => <tspan key={i} x="0" y={y + i * fs * 1.02}>{l}</tspan>)}
    </text>
  );
}

// ── Physics shot replay ──────────────────────────────────────────────────────

export interface ReplayShot { frames: number[][]; ids: string[]; durationMs: number }

const shotSig = (s: ReplayShot | null) => (s ? `${s.durationMs}:${s.frames.length}:${s.frames[0]?.join(',')}:${s.frames.at(-1)?.join(',')}` : '');

/**
 * Plays back a server-simulated shot. Returns interpolated positions for the discs that moved,
 * or null when nothing is playing (draw the state's resting positions then).
 * Shots already on screen when the board mounts are not replayed.
 */
export function useReplay(shot: ReplayShot | null): Map<string, [number, number]> | null {
  const [pos, setPos] = useState<Map<string, [number, number]> | null>(null);
  // Every update from the server brings a new copy of the same shot, so go by its content. Otherwise any
  // update that lands mid-shot (one always does as a game ends) would cut the shot off.
  const sig = shotSig(shot);
  const seen = useRef(sig);
  const latest = useRef(shot);
  latest.current = shot;
  useEffect(() => {
    const shot = latest.current;
    if (!shot || shot.frames.length < 2 || sig === seen.current) return;
    seen.current = sig;
    if (reducedMotion()) return;
    const start = performance.now();
    let raf = 0;
    const frame = () => {
      const t = performance.now() - start;
      const f = shot.frames;
      let i = 0;
      while (i < f.length - 2 && f[i + 1]![0]! <= t) i++;
      const a = f[i]!;
      const b = f[Math.min(i + 1, f.length - 1)]!;
      const span = Math.max(1, b[0]! - a[0]!);
      const k = Math.min(1, Math.max(0, (t - a[0]!) / span));
      const m = new Map<string, [number, number]>();
      for (let j = 1; j + 2 < a.length; j += 3) {
        const id = shot.ids[a[j]!]!;
        m.set(id, [a[j + 1]! + (b[j + 1]! - a[j + 1]!) * k, a[j + 2]! + (b[j + 2]! - a[j + 2]!) * k]);
      }
      setPos(m);
      if (t < shot.durationMs) raf = requestAnimationFrame(frame);
      else setPos(null);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      setPos(null);
    };
  }, [sig]);
  return pos;
}

// ── Aiming (slingshot drag) ──────────────────────────────────────────────────

export interface Aim { angle: number; power: number }

/**
 * Pointer handlers for "pull back and release" aiming on an SVG whose viewBox is in game units.
 * Drag away from the cue point; the shot goes the opposite way, power by drag length.
 */
export function useSlingshot(opts: { svg: React.RefObject<SVGGraphicsElement | null>; origin: [number, number]; maxPull: number; enabled: boolean; onAim(a: Aim): void; onRelease(a: Aim): void }) {
  const drag = useRef<Aim | null>(null);
  const toLocal = (e: RPointerEvent) => {
    // Map screen → local units of the target element (works inside rotated groups).
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(opts.svg.current!.getScreenCTM()!.inverse());
    return [p.x, p.y] as const;
  };
  const aimFrom = (e: RPointerEvent): Aim => {
    const [x, y] = toLocal(e);
    const dx = opts.origin[0] - x;
    const dy = opts.origin[1] - y;
    return { angle: Math.atan2(dy, dx), power: Math.min(1, Math.max(0.05, Math.hypot(dx, dy) / opts.maxPull)) };
  };
  return {
    onPointerDown(e: RPointerEvent) {
      if (!opts.enabled) return;
      (e.target as Element).setPointerCapture?.(e.pointerId);
      drag.current = aimFrom(e);
      opts.onAim(drag.current);
    },
    onPointerMove(e: RPointerEvent) {
      if (!drag.current) return;
      drag.current = aimFrom(e);
      opts.onAim(drag.current);
    },
    onPointerUp() {
      if (!drag.current) return;
      const a = drag.current;
      drag.current = null;
      if (a.power > 0.08) opts.onRelease(a);
    },
    onPointerCancel() {
      drag.current = null;
    },
  };
}

/** Keyboard/slider controls for aiming — the accessible twin of the slingshot. */
export function AimControls({ aim, setAim, onShoot, disabled, extra }: { aim: Aim; setAim(a: Aim): void; onShoot(): void; disabled: boolean; extra?: React.ReactNode }) {
  const deg = Math.round(((aim.angle * 180) / Math.PI + 360) % 360);
  return (
    <div className="flex flex-wrap items-end justify-center gap-4">
      {extra}
      <label className="flex flex-col text-sm font-semibold text-ink-2">
        Direction {deg}°
        <input type="range" min={0} max={359} value={deg} disabled={disabled} onChange={(e) => setAim({ ...aim, angle: (Number(e.target.value) * Math.PI) / 180 })} className="w-40 accent-[var(--c-blue)]" />
      </label>
      <label className="flex flex-col text-sm font-semibold text-ink-2">
        Power {Math.round(aim.power * 100)}%
        <input type="range" min={5} max={100} value={Math.round(aim.power * 100)} disabled={disabled} onChange={(e) => setAim({ ...aim, power: Number(e.target.value) / 100 })} className="w-40 accent-[var(--c-red)]" />
      </label>
      <Button onClick={onShoot} disabled={disabled} variant="highlight">Shoot</Button>
    </div>
  );
}

// ── Real-time arena ──────────────────────────────────────────────────────────

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

/**
 * Held-direction input for real-time games. Sends {type:'input',dx,dy} only when the direction
 * changes (the server keeps moving you until you send something else). Returns a setter for
 * touch joysticks.
 */
export function useArenaInput(send: (a: unknown) => void, enabled: boolean) {
  const held = useRef(new Set<string>());
  const touch = useRef<[number, number]>([0, 0]);
  const last = useRef('0,0');
  const lastSentAt = useRef(0);
  const trailing = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Sockets allow ~15 messages/s. Never send faster than every 80 ms, but always deliver the
  // latest direction (a dropped "stop" would leave you running).
  const flush = () => {
    trailing.current = null;
    let dx = touch.current[0];
    let dy = touch.current[1];
    for (const k of held.current) {
      dx += KEYS[k]![0];
      dy += KEYS[k]![1];
    }
    const len = Math.hypot(dx, dy);
    if (len < 0.2) {
      dx = 0;
      dy = 0;
    } else {
      // Snap to 16 directions at full speed — smooth enough, and far fewer messages.
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) * (Math.PI / 8);
      dx = Math.round(Math.cos(a) * 100) / 100;
      dy = Math.round(Math.sin(a) * 100) / 100;
    }
    const key = `${dx},${dy}`;
    if (key === last.current) return;
    last.current = key;
    lastSentAt.current = performance.now();
    send({ type: 'input', dx, dy });
  };
  const push = () => {
    if (trailing.current) return;
    const wait = 80 - (performance.now() - lastSentAt.current);
    if (wait <= 0) flush();
    else trailing.current = setTimeout(flush, wait);
  };
  useEffect(() => {
    if (!enabled) {
      held.current.clear();
      touch.current = [0, 0];
      if (trailing.current) clearTimeout(trailing.current);
      trailing.current = null;
      if (last.current !== '0,0') {
        last.current = '0,0';
        send({ type: 'input', dx: 0, dy: 0 });
      }
      return;
    }
    const down = (e: KeyboardEvent) => {
      if (!KEYS[e.code] || (e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      e.preventDefault();
      held.current.add(e.code);
      push();
    };
    const up = (e: KeyboardEvent) => {
      if (!KEYS[e.code]) return;
      held.current.delete(e.code);
      push();
    };
    const blur = () => {
      held.current.clear();
      push();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  return (dx: number, dy: number) => {
    touch.current = [dx, dy];
    push();
  };
}

/** On-screen thumbstick for touch screens. */
export function Joystick({ onMove, disabled, label = 'Move' }: { onMove(dx: number, dy: number): void; disabled?: boolean; label?: string }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState<[number, number]>([0, 0]);
  const update = (e: RPointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    if (len < 0.18) dx = dy = 0;
    setKnob([dx, dy]);
    onMove(dx, dy);
  };
  const end = () => {
    setKnob([0, 0]);
    onMove(0, 0);
  };
  return (
    <div
      ref={base}
      aria-label={label}
      role="application"
      className={clsx('relative size-32 touch-none select-none rounded-full border-2 border-rule bg-paper-3/70', disabled && 'opacity-40')}
      onPointerDown={(e) => {
        if (disabled) return;
        base.current!.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => e.buttons && !disabled && update(e)}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span className="absolute left-1/2 top-1/2 size-14 rounded-full bg-ink shadow-ink" style={{ transform: `translate(calc(-50% + ${knob[0] * 36}px), calc(-50% + ${knob[1] * 36}px))` }} />
    </div>
  );
}

/**
 * Smooths 15 Hz server positions into 60 fps motion: every frame, each point eases toward its
 * latest server position. Teleports (> `snap` units) jump straight there.
 */
export function useSmoothed(targets: Record<string, { x: number; y: number }>, snap = 160): Record<string, [number, number]> {
  const shown = useRef<Record<string, [number, number]>>({});
  const tgt = useRef(targets);
  tgt.current = targets;
  const [, force] = useState(0);
  useEffect(() => {
    let raf = 0;
    let prev = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      const k = 1 - Math.exp(-dt * 14);
      let moved = false;
      const next: Record<string, [number, number]> = {};
      for (const [id, t] of Object.entries(tgt.current)) {
        const cur = shown.current[id];
        if (!cur || Math.hypot(t.x - cur[0], t.y - cur[1]) > snap) next[id] = [t.x, t.y];
        else next[id] = [cur[0] + (t.x - cur[0]) * k, cur[1] + (t.y - cur[1]) * k];
        if (!cur || Math.abs(next[id]![0] - cur[0]) > 0.05 || Math.abs(next[id]![1] - cur[1]) > 0.05) moved = true;
      }
      shown.current = next;
      if (moved) force((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [snap]);
  // First render: no history yet.
  for (const [id, t] of Object.entries(targets)) if (!shown.current[id]) shown.current[id] = [t.x, t.y];
  return shown.current;
}

/** Shows a phase message (ready / result) as a big centred caption over an arena. */
export function ArenaCaption({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pointer-events-none absolute inset-x-0 top-[38%] text-center">
      <span className="rounded-2xl bg-ink/85 px-5 py-2 font-display text-2xl font-bold text-paper shadow-ink">{children}</span>
    </motion.div>
  );
}

/** The dice look a player has equipped (shown to everyone when they roll). */
export const diceSkin = (snap: RoomSnapshot, playerId: string | null | undefined) => shopItem(snap.players.find((p) => p.id === playerId)?.cosmetics?.dice)?.look ?? null;

export const fmtMs = (ms: number | null | undefined) => (ms == null ? '' : `${Math.ceil(ms / 1000)}s`);
export const nameOf = (names: Record<string, string>, id: string | null | undefined) => (id ? names[id] ?? 'Player' : '');
