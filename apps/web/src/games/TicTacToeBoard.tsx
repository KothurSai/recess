import clsx from 'clsx';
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
}: {
  board: (0 | 1 | null)[];
  size: number;
  winLine: number[] | null;
  canPlay: boolean;
  onPlace(cell: number): void;
  last?: number | null;
}) {
  return (
    <div
      className="grid w-full max-w-[min(92vw,30rem)] select-none"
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
            {v === 0 && <XMark className="absolute inset-[14%] text-c-blue" />}
            {v === 1 && <OMark className="absolute inset-[14%] text-c-red" />}
          </button>
        );
      })}
    </div>
  );
}

export default function TicTacToeBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<TicTacToeState>) {
  const myTurn = isPlayer && g.players[g.turn] === me && !g.finished;
  const last = g.history[g.history.length - 1]?.cell ?? null;
  return (
    <div className="space-y-6">
      <PlayerStrip snap={snap} me={me} ids={g.players} extra={(id) => (id === g.players[0] ? <XMark className="size-6 text-c-blue" /> : <OMark className="size-6 text-c-red" />)} />
      <TurnBanner snap={snap} me={me} yourTurn={`Your move — you're ${g.players[0] === me ? 'X' : 'O'}`} total={g.turnSeconds || undefined} />
      <div className="flex justify-center py-2">
        <TicTacToeGrid board={g.board} size={g.size} winLine={g.winLine} canPlay={myTurn && !pending} last={last} onPlace={(cell) => void act({ type: 'place', cell })} />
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
