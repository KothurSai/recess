import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { dropRow, type ConnectFourState } from '@recess/shared';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

const CELL = 64;
const DISC = ['#ef6461', '#f5c842'];
const DISC_BG = ['bg-c-red', 'bg-c-yellow'];

export default function ConnectFourBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<ConnectFourState>) {
  const myIdx = g.players.indexOf(me);
  const myTurn = isPlayer && g.players[g.turn] === me && !g.finished;
  const [hover, setHover] = useState<number | null>(null);
  const can = myTurn && !pending;
  const drop = (c: number) => can && dropRow(g, c) >= 0 && void act({ type: 'drop', col: c });

  useEffect(() => {
    if (!can) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea')) return;
      const n = Number(e.key);
      if (n >= 1 && n <= g.cols) drop(n - 1);
      if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? Math.floor(g.cols / 2)) - 1));
      if (e.key === 'ArrowRight') setHover((h) => Math.min(g.cols - 1, (h ?? Math.floor(g.cols / 2)) + 1));
      if ((e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') && hover !== null) {
        e.preventDefault();
        drop(hover);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const W = g.cols * CELL;
  const H = g.rows * CELL;
  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} colors={{ [g.players[0]]: DISC_BG[0]!, [g.players[1]]: DISC_BG[1]! }} />
      <TurnBanner snap={snap} me={me} yourTurn="Your move — drop a disc" total={g.cfg.turnSeconds || undefined} />
      <div className="flex justify-center">
        <svg viewBox={`0 -${CELL} ${W} ${H + CELL}`} className="w-full max-w-[min(94vw,36rem)] touch-manipulation select-none" role="grid" aria-label="Connect 4 board" onMouseLeave={() => setHover(null)}>
          <defs>
            <mask id="c4-holes">
              <rect x="0" y="0" width={W} height={H} fill="white" />
              {Array.from({ length: g.rows * g.cols }, (_, i) => (
                <circle key={i} cx={(i % g.cols) * CELL + CELL / 2} cy={Math.floor(i / g.cols) * CELL + CELL / 2} r={CELL * 0.38} fill="black" />
              ))}
            </mask>
          </defs>
          {/* Hover preview disc above the column */}
          {can && hover !== null && dropRow(g, hover) >= 0 && (
            <motion.circle animate={{ cx: hover * CELL + CELL / 2 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} cy={-CELL / 2} r={CELL * 0.36} fill={DISC[myIdx]} opacity={0.6} />
          )}
          {/* Discs sit behind the board so they show through the holes */}
          {g.board.map((v, i) => {
            if (v === null) return null;
            const r = Math.floor(i / g.cols);
            const c = i % g.cols;
            const isLast = g.last && g.last.row === r && g.last.col === c;
            return (
              <motion.circle
                key={i}
                cx={c * CELL + CELL / 2}
                initial={isLast ? { cy: -CELL / 2 } : false}
                animate={{ cy: r * CELL + CELL / 2 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18, mass: 0.8 }}
                r={CELL * 0.38}
                fill={DISC[v]}
              />
            );
          })}
          <rect x="0" y="0" width={W} height={H} rx="14" fill="#2f5bd8" mask="url(#c4-holes)" />
          {g.winLine?.map((i) => (
            <circle key={`w${i}`} cx={(i % g.cols) * CELL + CELL / 2} cy={Math.floor(i / g.cols) * CELL + CELL / 2} r={CELL * 0.26} fill="none" stroke="#fff" strokeWidth="5" className="animate-pulse" />
          ))}
          {/* Column hit areas */}
          {Array.from({ length: g.cols }, (_, c) => (
            <rect
              key={`col${c}`}
              x={c * CELL}
              y={-CELL}
              width={CELL}
              height={H + CELL}
              fill={hover === c && can ? 'rgba(255,255,255,0.08)' : 'transparent'}
              className={clsx(can && dropRow(g, c) >= 0 && 'cursor-pointer')}
              onMouseEnter={() => setHover(c)}
              onClick={() => drop(c)}
              role="button"
              aria-label={`Drop in column ${c + 1}${dropRow(g, c) < 0 ? ' (full)' : ''}`}
            />
          ))}
        </svg>
      </div>
      <p className="text-center text-sm text-ink-3">
        {g.last?.auto ? `${nameOf(g.names, g.players[g.last.player])} ran out of time — a random column was played. ` : ''}
        Tap a column, or press 1–{g.cols} on a keyboard.
      </p>
    </div>
  );
}
