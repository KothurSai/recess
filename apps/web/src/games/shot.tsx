import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { SHOT_AIM_MS, SHOT_SLIDE_MS, trackAt } from '@recess/shared';
import { reducedMotion } from '@/lib/motion';
import { play } from '@/lib/sound';

/**
 * Moving pieces for the games where a shot rolls to rest (Carrom, Goli).
 *
 * Each piece is its own small layer that the graphics card slides around, placed directly on every frame:
 * React only renders when a shot starts and ends, and the board underneath is never repainted. Positions are in
 * board units (0–1000).
 */
export type XY = [number, number];
export interface Shot { tracks?: number[][]; ids: string[]; durationMs: number; hits?: [number, number][]; pocketed?: string[]; angle?: number; power?: number }
export interface Piece { id: string; r: number; /** Where it rests; null when it's off the board. */ at: XY | null; node?: ReactNode }
export interface Aiming { at: XY; angle: number; power: number }

/** Matches saved before 0.8 hold 20 positions a second instead of paths. */
function tracksOf(shot: Shot & { frames?: number[][] }): number[][] {
  if (shot.tracks) return shot.tracks;
  const by = new Map<number, number[]>();
  for (const f of shot.frames ?? [])
    for (let j = 1; j + 2 < f.length; j += 3) {
      if (!by.has(f[j]!)) by.set(f[j]!, [f[j]!]);
      by.get(f[j]!)!.push(f[0]!, f[j + 1]!, f[j + 2]!, 0);
    }
  return [...by.values()];
}

const inOut = (k: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, k)))) / 2;

export function useShotLayer(o: {
  /** Changes with every shot. */
  shotKey: number;
  shot: Shot | null;
  friction: number;
  pieces: Piece[];
  /** The piece that is struck. */
  cue: string;
  /** How it looks: during a shot it belongs to whoever took it, afterwards to whoever is next. */
  cueNode(playing: boolean): ReactNode;
  /** The viewer took this shot, and has already seen it lined up. */
  mine: boolean;
  /** Way from wherever the cue is to where it's shot from, k from 0 to 1. */
  slide?: (from: XY, to: XY, k: number) => XY;
  /** While someone lines up: spots they might try, k from 0 to 1. */
  roam?: ((k: number) => XY) | null;
  className?: string;
  style?: CSSProperties;
}) {
  const [playing, setPlaying] = useState(false);
  const [aiming, setAiming] = useState<Aiming | null>(null);
  const els = useRef(new Map<string, HTMLDivElement>());
  const drawn = useRef(new Map<string, XY>());
  const running = useRef(false);
  const seen = useRef<number | null>(o.shotKey);
  const now = useRef(o);
  now.current = o;

  const put = (p: Piece, [x, y]: XY, scale = 1, opacity = 1) => {
    const el = els.current.get(p.id);
    if (!el) return;
    drawn.current.set(p.id, [x, y]);
    el.style.transform = `translate(${((x - p.r) / (2 * p.r)) * 100}%, ${((y - p.r) / (2 * p.r)) * 100}%) scale(${scale})`;
    el.style.opacity = String(opacity);
  };
  const rest = (skipCue = false) => {
    for (const p of now.current.pieces) {
      if (skipCue && p.id === now.current.cue) continue;
      if (p.at) put(p, p.at);
      else put(p, drawn.current.get(p.id) ?? [500, 500], 0.6, 0);
    }
  };
  const ease = (how: string) => { for (const el of els.current.values()) el.style.transition = how; };

  // A new shot. Before paint, so nobody sees where the pieces end up first.
  useLayoutEffect(() => {
    const { shot, cue, mine, slide, friction } = now.current;
    if (o.shotKey === seen.current) return;
    seen.current = o.shotKey;
    if (!shot || reducedMotion()) return;
    const tracks = tracksOf(shot);
    const byId = new Map(now.current.pieces.map((p) => [p.id, p]));
    const moving = tracks.flatMap((t) => { const p = byId.get(shot.ids[t[0]!]!); return p ? [{ p, t, fell: !!shot.pocketed?.includes(p.id), end: t[t.length - 4]! }] : []; });
    const lead = moving.find((m) => m.p.id === cue);
    if (!lead) return;
    const from = drawn.current.get(cue) ?? null;
    const start: XY = [lead.t[2]!, lead.t[3]!];
    const away = !from || Math.hypot(from[0] - start[0], from[1] - start[1]) > 8;
    const lineUp = !mine || away;
    const slideMs = away ? SHOT_SLIDE_MS : 0;
    const aimMs = lineUp ? SHOT_AIM_MS : 0;
    const back = 26 * (shot.power ?? 0.5);
    running.current = true;
    setPlaying(true);
    ease('none');
    // Everything back where it was before the shot.
    for (const p of now.current.pieces) if (p.id !== cue && !moving.some((m) => m.p === p)) put(p, p.at ?? [500, 500], 1, p.at ? 1 : 0);
    for (const m of moving) if (m !== lead) put(m.p, trackAt(m.t, 0, friction));
    put(lead.p, lineUp && from ? from : start);
    let raf = 0;
    let drew = false;
    let heard = 0;
    let lastKnock = -1000;
    const began = performance.now();
    const frame = (stamp: number) => {
      let t = stamp - began;
      if (t < slideMs) {
        // Lifted a little while it's carried along.
        put(lead.p, (slide ?? ((a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]))(from ?? start, start, inOut(t / slideMs)), 1 + 0.1 * Math.sin((Math.PI * t) / slideMs));
        raf = requestAnimationFrame(frame);
        return;
      }
      t -= slideMs;
      if (t < aimMs) {
        if (!drew) {
          drew = true;
          setAiming({ at: start, angle: shot.angle ?? 0, power: shot.power ?? 0.5 });
        }
        const k = inOut(t / (aimMs * 0.75)) * back;
        put(lead.p, [start[0] - Math.cos(shot.angle ?? 0) * k, start[1] - Math.sin(shot.angle ?? 0) * k]);
        raf = requestAnimationFrame(frame);
        return;
      }
      t -= aimMs;
      if (drew) {
        drew = false;
        setAiming(null);
      }
      for (const m of moving) {
        const k = m.fell ? Math.min(1, Math.max(0, (t - m.end) / 170)) : 0;
        put(m.p, trackAt(m.t, t, friction), 1 - 0.45 * k, 1 - k);
      }
      for (const hits = shot.hits ?? []; heard < hits.length && hits[heard]![0] <= t; heard++)
        if (t - lastKnock > 70) {
          lastKnock = t;
          play('tap');
        }
      if (t < shot.durationMs + 60) {
        raf = requestAnimationFrame(frame);
        return;
      }
      running.current = false;
      // Coins knocked out fade, and the striker glides over to whoever is next.
      ease('opacity .25s, transform .3s');
      rest();
      setPlaying(false);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      if (!running.current) return;
      running.current = false;
      seen.current = null;
      setPlaying(false);
      setAiming(null);
    };
  }, [o.shotKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const roaming = !!o.roam && !playing;
  useLayoutEffect(() => {
    if (!running.current) rest(roaming && drawn.current.has(o.cue));
  });
  // The glide after a shot is over: from now on follow the finger exactly.
  useEffect(() => {
    if (playing) return;
    const t = setTimeout(() => { if (!running.current) ease('opacity .25s'); }, 320);
    return () => clearTimeout(t);
  }, [playing]);

  // Someone is lining up: the cue drifts between spots they might try.
  useEffect(() => {
    if (!roaming || reducedMotion()) return;
    let raf = 0;
    let at = 0.5;
    let goal = 0.5;
    let next = 0;
    let prev = 0;
    const loop = (t: number) => {
      const { roam, pieces, cue } = now.current;
      const p = pieces.find((x) => x.id === cue);
      if (running.current || !roam || !p) return;
      if (!prev) {
        prev = t;
        next = t + 350;
      }
      if (t > next) {
        goal = 0.12 + Math.random() * 0.76;
        next = t + 700 + Math.random() * 900;
      }
      const was = at;
      at += (goal - at) * (1 - Math.exp(-(t - prev) / 190));
      prev = t;
      if (Math.abs(at - was) > 0.0002) put(p, roam(at));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [roaming, o.shotKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const layer = (
    <div className="pointer-events-none absolute inset-0" style={o.style} aria-hidden data-shot={playing ? 'playing' : 'still'}>
      {o.pieces.map((p) => (
        <div key={p.id} data-piece={p.id} ref={(el) => void (el ? els.current.set(p.id, el) : els.current.delete(p.id))} className="absolute left-0 top-0 aspect-square will-change-transform" style={{ width: `${p.r / 5}%` }}>
          {p.id === o.cue ? o.cueNode(playing) : p.node}
        </div>
      ))}
    </div>
  );
  return { layer, playing, aiming };
}

/** The line someone else draws back before letting go. */
export function PullBack({ a, reach, pull }: { a: Aiming; reach: number; pull: number }) {
  const [c, s] = [Math.cos(a.angle), Math.sin(a.angle)];
  const [x, y] = a.at;
  return (
    <g pointerEvents="none">
      <motion.line initial={{ opacity: 0 }} animate={{ opacity: 0.8 }} transition={{ duration: 0.2 }} x1={x} y1={y} x2={x + c * (90 + a.power * reach)} y2={y + s * (90 + a.power * reach)} stroke="#1e2b5c" strokeWidth="4" strokeDasharray="10 10" />
      <motion.line initial={{ x2: x, y2: y }} animate={{ x2: x - c * a.power * pull, y2: y - s * a.power * pull }} transition={{ duration: 0.38, ease: 'easeOut' }} x1={x} y1={y} stroke="#c9432f" strokeWidth="6" strokeLinecap="round" />
    </g>
  );
}
