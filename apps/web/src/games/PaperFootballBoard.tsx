import { Mark } from '@/components/Sticker';
import { useEffect } from 'react';
import { gearOf } from '@/components/Gear';
import { spring } from '@/lib/motion';
import { motion } from 'framer-motion';
import type { PaperFootballState, Pt } from '@recess/shared';
import { PlayerStrip, SEAT_COLORS, SEAT_STROKE, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

/** `legal` holds the directions (dx, dy) the ball can move this turn. */
type View = PaperFootballState & { legal: Pt[]; mouth: [number, number] };
const G = 44;
const PAD = 30;

const KEY_DIRS: Record<string, Pt> = { q: [-1, -1], w: [0, -1], e: [1, -1], a: [-1, 0], d: [1, 0], z: [-1, 1], x: [0, 1], c: [1, 1] };

export default function PaperFootballBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const myTurn = isPlayer && g.players[g.turn] === me && g.winner === null;
  const W = g.cfg.width;
  const H = g.cfg.height;
  const X = (x: number) => PAD + x * G;
  const Y = (y: number) => PAD + (y + 1) * G;
  const [m0, m1] = g.mouth;
  const can = myTurn && !pending;
  const move = (d: Pt) => can && void act({ type: 'move', dx: d[0], dy: d[1] });
  const targets = g.legal.map((d) => ({ d, to: [g.ball[0] + d[0], g.ball[1] + d[1]] as Pt }));

  useEffect(() => {
    if (!can) return;
    const onKey = (e: KeyboardEvent) => {
      const d = KEY_DIRS[e.key.toLowerCase()];
      if (!d || (e.target as HTMLElement)?.closest?.('input,textarea')) return;
      if (g.legal.some((p) => p[0] === d[0] && p[1] === d[1])) void act({ type: 'move', dx: d[0], dy: d[1] });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [can, g.ball, g.legal, act]);

  const edges = g.edges.map((e) => e.split('|').map((p) => p.split(',').map(Number)) as [Pt, Pt]);
  const pathKeys = new Set(g.path.map((p) => [p.from, p.to].map((q) => q.join(',')).sort().join('|')));
  const myIdx = g.players.indexOf(me);
  const ballMark = gearOf(snap, g.players[g.turn])?.emblem;
  const attack = (i: number) => (i === 0 ? 'top' : 'bottom');

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} colors={{ [g.players[0]]: SEAT_COLORS[0]!, [g.players[1]]: SEAT_COLORS[1]! }} scores={{ [g.players[0]]: g.goals[0], [g.players[1]]: g.goals[1] }} />
      <TurnBanner snap={snap} me={me} yourTurn="Your move — draw a line" total={g.cfg.turnSeconds || undefined}>
        <span className="text-sm font-semibold text-ink-2">First to {g.cfg.goalsToWin}</span>
      </TurnBanner>
      {myIdx >= 0 && <p className="text-center text-sm text-ink-2">You attack the <b>{attack(myIdx)}</b> goal. Bounce off used dots and walls to keep moving.</p>}
      <div className="flex justify-center">
        <svg viewBox={`0 0 ${PAD * 2 + W * G} ${PAD * 2 + (H + 2) * G}`} className="w-full max-w-[min(94vw,30rem)] touch-manipulation" role="group" aria-label="Paper football pitch">
          <rect x={X(0)} y={Y(0)} width={W * G} height={H * G} fill="var(--c-green)" fillOpacity={0.12} stroke="var(--ink)" strokeWidth={3} />
          <rect x={X(m0)} y={Y(-1)} width={(m1 - m0) * G} height={G} fill={SEAT_STROKE[0]} fillOpacity={0.2} stroke="var(--ink)" strokeWidth={3} />
          <rect x={X(m0)} y={Y(H)} width={(m1 - m0) * G} height={G} fill={SEAT_STROKE[1]} fillOpacity={0.2} stroke="var(--ink)" strokeWidth={3} />
          <line x1={X(0)} y1={Y(H / 2)} x2={X(W)} y2={Y(H / 2)} stroke="var(--ink)" strokeOpacity={0.25} strokeDasharray="4 6" />
          {Array.from({ length: H + 1 }, (_, y) => Array.from({ length: W + 1 }, (_, x) => <circle key={`${x},${y}`} cx={X(x)} cy={Y(y)} r={2.4} fill="var(--ink)" opacity={0.35} />))}
          {edges.map(([a, b], i) => {
            const k = [a.join(','), b.join(',')].sort().join('|');
            const mine = g.path.find((p) => [p.from, p.to].map((q) => q.join(',')).sort().join('|') === k);
            return <line key={i} x1={X(a[0])} y1={Y(a[1])} x2={X(b[0])} y2={Y(b[1])} stroke={mine ? SEAT_STROKE[mine.player] : 'var(--ink)'} strokeWidth={pathKeys.has(k) ? 4 : 2.6} strokeLinecap="round" />;
          })}
          {can &&
            targets.map(({ d, to: p }) => (
              <g key={p.join(',')} role="button" tabIndex={0} aria-label={`Move to ${p[0]}, ${p[1]}`} onClick={() => move(d)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), move(d))} className="cursor-pointer focus:outline-none">
                <line x1={X(g.ball[0])} y1={Y(g.ball[1])} x2={X(p[0])} y2={Y(p[1])} stroke="var(--hi)" strokeWidth={14} strokeLinecap="round" opacity={0.0} className="hover:opacity-60" />
                <circle cx={X(p[0])} cy={Y(p[1])} r={11} fill="var(--hi)" stroke="var(--ink)" strokeWidth={2} opacity={0.9} />
              </g>
            ))}
          <motion.g initial={false} animate={{ x: X(g.ball[0]), y: Y(g.ball[1]) }} transition={spring.settle}>
            {ballMark ? <Mark e={ballMark} s={38} /> : <circle r={9} fill="var(--ink)" stroke="var(--paper-2)" strokeWidth={3} />}
          </motion.g>
        </svg>
      </div>
      {g.lastGoal && (
        <p className="text-center font-display text-xl font-bold" aria-live="polite">
          {g.lastGoal.how === 'goal' ? 'GOAL! ' : 'Stuck — point to '} {nameOf(g.names, g.players[g.lastGoal.scorer])}
        </p>
      )}
      <p className="text-center text-sm text-ink-3">Tap a glowing dot, or use Q W E / A D / Z X C on a keyboard.</p>
    </div>
  );
}
