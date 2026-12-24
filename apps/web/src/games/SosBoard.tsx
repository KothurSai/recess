import { Mark } from '@/components/Sticker';
import { useState } from 'react';
import { emblems } from '@/components/Gear';
import { motion } from 'framer-motion';
import { ease } from '@/lib/motion';
import clsx from 'clsx';
import type { SosState } from '@recess/shared';
import { Segmented } from '@/components/ui';
import { PlayerStrip, SEAT_COLORS, SEAT_STROKE, SEAT_TEXT, TurnBanner, type BoardProps } from './common';

export default function SosBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<SosState>) {
  const [letter, setLetter] = useState<'S' | 'O'>('S');
  const myTurn = isPlayer && g.players[g.turn] === me && !g.finished;
  const marks = emblems(snap, g.players);
  const cell = 100 / g.size;
  const center = (i: number) => [((i % g.size) + 0.5) * cell, (Math.floor(i / g.size) + 0.5) * cell] as const;
  return (
    <div className="space-y-6">
      <PlayerStrip
        snap={snap}
        me={me}
        ids={g.players}
        colors={Object.fromEntries(g.players.map((p, i) => [p, SEAT_COLORS[i]!]))}
        scores={Object.fromEntries(g.players.map((p, i) => [p, g.scores[i]]))}
      />
      <TurnBanner snap={snap} me={me} yourTurn="Your turn — place a letter" total={g.turnSeconds || undefined}>
        {myTurn && <Segmented label="Letter to place" value={letter} onChange={setLetter} options={[{ value: 'S', label: 'S' }, { value: 'O', label: 'O' }]} />}
      </TurnBanner>
      <div className="flex justify-center">
        <div className="relative w-full max-w-[min(94vw,34rem)]">
          <div className="grid border-[3px] border-ink/70" style={{ gridTemplateColumns: `repeat(${g.size}, minmax(0,1fr))` }} role="grid" aria-label="SOS board">
            {g.board.map((v, i) => (
              <button
                key={i}
                role="gridcell"
                disabled={!myTurn || pending || v !== null}
                onClick={() => void act({ type: 'place', cell: i, letter })}
                aria-label={`Row ${Math.floor(i / g.size) + 1}, column ${(i % g.size) + 1}: ${v ?? 'empty'}`}
                className={clsx(
                  'aspect-square border border-ink/25 font-hand text-[min(7vw,2.6rem)] font-bold leading-none transition',
                  v === null && myTurn && 'hover:bg-hi/40',
                  g.lastCell === i && 'bg-hi/40',
                  v !== null && SEAT_TEXT[g.owners[i] ?? 0],
                )}
              >
                {v ?? (myTurn ? <span className="opacity-0 hover:opacity-30">{letter}</span> : '')}
              </button>
            ))}
          </div>
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
            {g.lines.map((l, k) => {
              const [x1, y1] = center(l.cells[0]);
              const [x2, y2] = center(l.cells[2]);
              const mark = marks[g.players[l.player]!];
              return (
                <g key={k}>
                  <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke={SEAT_STROKE[l.player]} strokeOpacity={0.55} strokeWidth={1.6} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, ease }} />
                  {mark && <g className="stamp"><Mark e={mark} x={x2} y={y2} s={cell * 0.6} /></g>}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <p className="text-center text-sm text-ink-3">Spell S-O-S in any direction to score and play again.</p>
    </div>
  );
}
