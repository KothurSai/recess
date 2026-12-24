import { Mark } from '@/components/Sticker';
import { useEffect, useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { BOX_W, ROW_DEPTH, STAPOO_ROWS, THROW_OFFSET, type StapooState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, SEAT_STROKE, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

const COURT = STAPOO_ROWS.length * ROW_DEPTH;
const PAD = 40;
const VW = BOX_W * 2 + PAD * 2;
const VH = COURT + THROW_OFFSET + PAD * 2;
// Court y (0 = start line, COURT = far end) → SVG y.
const sy = (y: number) => PAD + COURT - y;
const sx = (x: number) => VW / 2 + x;

function boxRect(row: number, i: number) {
  const boxes = STAPOO_ROWS[row]!;
  const w = boxes.length === 1 ? BOX_W : BOX_W;
  const x = boxes.length === 1 ? -BOX_W / 2 : i === 0 ? -BOX_W : 0;
  return { x: sx(x), y: sy((row + 1) * ROW_DEPTH), w, h: ROW_DEPTH };
}

export default function StapooBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<StapooState>) {
  const current = g.players[g.turn]!;
  const myTurn = isPlayer && current === me && g.phase !== 'done';
  const [aim, setAim] = useState(0);
  const [power, setPower] = useState(0);
  const charging = useRef<number | null>(null);
  const target = g.levels[current]!;
  const seat = g.players.indexOf(current);

  // Hold to charge (power rises then falls), release to throw.
  const startCharge = () => {
    if (!myTurn || g.phase !== 'throw' || pending) return;
    const t0 = performance.now();
    const tick = () => {
      const t = ((performance.now() - t0) / 1400) % 2;
      setPower(t < 1 ? t : 2 - t);
      charging.current = requestAnimationFrame(tick);
    };
    charging.current = requestAnimationFrame(tick);
  };
  const release = () => {
    if (charging.current === null) return;
    cancelAnimationFrame(charging.current);
    charging.current = null;
    void act({ type: 'throw', power, aim });
  };
  useEffect(
    () => () => {
      if (charging.current) cancelAnimationFrame(charging.current);
    },
    [],
  );

  // Where the hopper is: the row of the previous hop (or the start).
  const hopRow = g.phase === 'hop' && g.hopIndex > 0 ? g.path[g.hopIndex - 1]! : null;
  const hopper = hopRow === null ? [0, -THROW_OFFSET / 2] : [0, hopRow * ROW_DEPTH + ROW_DEPTH / 2];
  const hop = (row: number) => myTurn && g.phase === 'hop' && !pending && void act({ type: 'hop', row });

  // Keyboard: Space to charge/throw; number keys hop to a box.
  useEffect(() => {
    if (!myTurn) return;
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea')) return;
      if (e.code === 'Space' && g.phase === 'throw' && charging.current === null && !e.repeat) {
        e.preventDefault();
        startCharge();
      }
      if (g.phase === 'hop' && /^[1-8]$/.test(e.key)) {
        const box = Number(e.key);
        const row = STAPOO_ROWS.findIndex((r) => r.includes(box));
        hop(row);
      }
    };
    const up = (e: KeyboardEvent) => e.code === 'Space' && release();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  });

  return (
    <div className="space-y-4">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={Object.fromEntries(g.players.map((p) => [p, Math.min(8, g.levels[p]! - 1)]))} extra={(id) => <span className="text-xs text-ink-3">{g.cfg.turnsEach - (g.turnsTaken[id] ?? 0)} turns</span>} />
      <TurnBanner snap={snap} me={me} yourTurn={g.phase === 'throw' ? `Throw your stone into box ${target}` : 'Hop! Tap the next box — skip the one with your stone'} total={g.phase === 'hop' ? g.cfg.hopSeconds : undefined} />
      <div className="grid items-start gap-5 md:grid-cols-[auto_1fr]">
        <svg viewBox={`0 0 ${VW} ${VH}`} className="mx-auto h-[min(70vh,36rem)] w-auto select-none rounded-3xl bg-[#b9b2a6] shadow-ink" role="group" aria-label="Hopscotch court">
          <rect width={VW} height={VH} fill="#a9a196" />
          {STAPOO_ROWS.map((boxes, r) =>
            boxes.map((b, i) => {
              const rc = boxRect(r, i);
              const isTarget = b === target && g.phase !== 'done';
              const done = b < target;
              return (
                <g key={b} onClick={() => hop(r)} role={myTurn && g.phase === 'hop' ? 'button' : undefined} aria-label={`Box ${b}`} className={clsx(myTurn && g.phase === 'hop' && 'cursor-pointer')}>
                  <rect x={rc.x} y={rc.y} width={rc.w} height={rc.h} fill={isTarget ? '#fff4b8' : done ? '#e3f0e7' : '#ece7dd'} stroke="#f8f8f8" strokeWidth="6" />
                  <text x={rc.x + rc.w / 2} y={rc.y + rc.h / 2 + 16} textAnchor="middle" fontFamily="var(--font-hand)" fontSize="46" fontWeight="700" fill="#5d5548">{b}</text>
                </g>
              );
            }),
          )}
          <line x1={sx(-BOX_W - 20)} y1={sy(-THROW_OFFSET)} x2={sx(BOX_W + 20)} y2={sy(-THROW_OFFSET)} stroke="#f8f8f8" strokeWidth="5" strokeDasharray="10 8" />
          {g.stone && (
            <g key={`${g.stone.x},${g.stone.y},${g.stone.player}`} className="stone-drop">
              <ellipse cx={sx(g.stone.x)} cy={sy(g.stone.y)} rx="16" ry="11" fill="#3c3a36" stroke="#fff" strokeWidth="3">
                <title>{g.stone.box ? `Stone in box ${g.stone.box}` : 'Stone on a line'}</title>
              </ellipse>
              {gearOf(snap, g.stone.player) && <Mark e={gearOf(snap, g.stone.player)!.emblem} x={sx(g.stone.x)} y={sy(g.stone.y)} s={38} />}
            </g>
          )}
          {g.phase === 'hop' && (
            <motion.g initial={false} animate={{ x: sx(hopper[0]!), y: sy(hopper[1]!) }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
              <circle r="20" fill={SEAT_STROKE[seat % 4]} stroke="#1e2b5c" strokeWidth="4" />
              <text y="7" textAnchor="middle" fontSize="18">🦶</text>
            </motion.g>
          )}
          {myTurn && g.phase === 'throw' && (
            <g pointerEvents="none">
              <line x1={sx(0)} y1={sy(-THROW_OFFSET)} x2={sx(aim * BOX_W)} y2={sy(power * (COURT + 40) - THROW_OFFSET)} stroke="#1e2b5c" strokeWidth="4" strokeDasharray="8 8" />
              <circle cx={sx(aim * BOX_W)} cy={sy(power * (COURT + 40) - THROW_OFFSET)} r="12" fill="none" stroke="#1e2b5c" strokeWidth="3" />
            </g>
          )}
        </svg>
        <aside className="space-y-4">
          {myTurn && g.phase === 'throw' && (
            <div className="space-y-3">
              <label className="flex flex-col text-sm font-semibold text-ink-2">
                Aim left / right
                <input type="range" min={-100} max={100} value={Math.round(aim * 100)} onChange={(e) => setAim(Number(e.target.value) / 100)} className="w-56" />
              </label>
              <div className="h-4 w-56 overflow-hidden rounded-full bg-paper-3" aria-hidden>
                <div className="h-full bg-c-red" style={{ width: `${power * 100}%` }} />
              </div>
              <Button size="lg" variant="highlight" onPointerDown={startCharge} onPointerUp={release} onPointerLeave={release} disabled={pending} className="w-56 touch-none select-none">
                Hold to swing, let go to throw
              </Button>
              <p className="text-xs text-ink-3">Keyboard: hold Space. The stone wobbles a little, just like real life.</p>
            </div>
          )}
          {myTurn && g.phase === 'hop' && <p className="text-ink-2">Tap boxes in order up the court and back — but never the box with your stone. Keys 1–8 work too. Hop {g.hopIndex + 1} of {g.path.length}.</p>}
          {g.lastResult && (
            <p className={clsx('font-semibold', g.lastResult.ok ? 'text-good' : 'text-bad')} aria-live="polite">
              {nameOf(g.names, g.lastResult.player)}: {g.lastResult.reason}
            </p>
          )}
          <p className="text-sm text-ink-3">Clear boxes 1 to 8 in order: land your stone in the box, then hop the court without touching it. Furthest along wins.</p>
        </aside>
      </div>
    </div>
  );
}
