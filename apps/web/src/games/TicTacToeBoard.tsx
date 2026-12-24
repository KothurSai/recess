import { stickerUrl } from '@/components/Sticker';
import clsx from 'clsx';
import { emblems } from '@/components/Gear';
import { motion } from 'framer-motion';
import { ease } from '@/lib/motion';
import type { TicTacToeState } from '@recess/shared';
import { OMark, PlayerStrip, TurnBanner, XMark, type BoardProps } from './common';

/** Pure grid used by both the live game and the landing-page demo. */
export function TicTacToeGrid({
  board,
  size,
  winLine,
  canPlay,
  onPlace,
  last,
  marks,
}: {
  board: (0 | 1 | null)[];
  size: number;
  winLine: number[] | null;
  canPlay: boolean;
  onPlace(cell: number): void;
  last?: number | null;
  /** Optional emblems to draw instead of X and O. */
  marks?: [string | undefined, string | undefined];
}) {
  const at = (i: number) => [((i % size) + 0.5) * (100 / size), (Math.floor(i / size) + 0.5) * (100 / size)] as const;
  return (
    <div className="relative w-full max-w-[min(92vw,30rem)]">
    <div
      className="grid w-full select-none"
      style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      role="grid"
      aria-label={`Tic tac toe board, ${size} by ${size}`}
    >
      {board.map((v, i) => {
        const r = Math.floor(i / size);
        const c = i % size;
        const win = winLine?.includes(i);
        const empty = v === null;
        return (
          <button
            key={i}
            role="gridcell"
            aria-label={`Row ${r + 1}, column ${c + 1}: ${v === 0 ? 'X' : v === 1 ? 'O' : 'empty'}`}
            disabled={!canPlay || !empty}
            onClick={() => onPlace(i)}
            className={clsx(
              'relative aspect-square border-ink/70 transition',
              c < size - 1 && 'border-r-[3px]',
              r < size - 1 && 'border-b-[3px]',
              empty && canPlay && 'hover:bg-hi/40 focus-visible:bg-hi/40',
              win && 'bg-hi/60',
              last === i && !win && 'bg-ink/5',
            )}
          >
            {v !== null && marks?.[v] ? (
              <span className={clsx('stamp absolute inset-[9%] grid place-items-center rounded-full', v === 0 ? 'bg-c-blue/25' : 'bg-c-red/25')} aria-hidden>
                <img src={stickerUrl(marks[v]!)} alt="" draggable={false} className="size-[82%]" />
              </span>
            ) : v === 0 ? (
              <XMark className="absolute inset-[14%] text-c-blue" />
            ) : v === 1 ? (
              <OMark className="absolute inset-[14%] text-c-red" />
            ) : null}
          </button>
        );
      })}
    </div>
      {winLine && winLine.length > 1 && (
        <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
          <motion.line x1={at(winLine[0]!)[0]} y1={at(winLine[0]!)[1]} x2={at(winLine.at(-1)!)[0]} y2={at(winLine.at(-1)!)[1]} stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.25, ease }} />
        </svg>
      )}
    </div>
  );
}

export default function TicTacToeBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<TicTacToeState>) {
  const myTurn = isPlayer && g.players[g.turn] === me && !g.finished;
  const last = g.history[g.history.length - 1]?.cell ?? null;
  const e = emblems(snap, g.players);
  const marks: [string | undefined, string | undefined] = [e[g.players[0]], e[g.players[1]]];
  return (
    <div className="space-y-6">
      <PlayerStrip snap={snap} me={me} ids={g.players} extra={(id) => (id === g.players[0] ? <XMark className="size-6 text-c-blue" /> : <OMark className="size-6 text-c-red" />)} />
      <TurnBanner snap={snap} me={me} yourTurn={`Your move — you're ${g.players[0] === me ? 'X' : 'O'}`} total={g.turnSeconds || undefined} />
      <div className="flex justify-center py-2">
        <TicTacToeGrid board={g.board} size={g.size} winLine={g.winLine} marks={marks} canPlay={myTurn && !pending} last={last} onPlace={(cell) => void act({ type: 'place', cell })} />
      </div>
      <p className="text-center text-sm text-ink-3">
        {g.winLength} in a row wins. {g.history.length} move{g.history.length === 1 ? '' : 's'} played.
      </p>
      {g.history.length > 0 && (
        <details className="mx-auto max-w-md text-sm">
          <summary className="cursor-pointer font-semibold text-ink-2">Move history</summary>
          <ol className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 font-hand text-xl sm:grid-cols-3">
            {g.history.map((h, i) => (
              <li key={i}>
                {i + 1}. {h.player === g.players[0] ? 'X' : 'O'} → r{Math.floor(h.cell / g.size) + 1}c{(h.cell % g.size) + 1}
                {h.auto && <span className="text-ink-3"> (timeout)</span>}
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
