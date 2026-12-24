import { Mark } from '@/components/Sticker';
import { emblems } from '@/components/Gear';
import type { DotsState } from '@recess/shared';
import { PlayerStrip, SEAT_COLORS, SEAT_STROKE, TurnBanner, playerById, type BoardProps } from './common';

const GAP = 60;
const PAD = 18;

export default function DotsBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<DotsState>) {
  const myTurn = isPlayer && g.players[g.turn] === me && !g.finished;
  const w = g.cols * GAP + PAD * 2;
  const h = g.rows * GAP + PAD * 2;
  const can = myTurn && !pending;
  const marks = emblems(snap, g.players);
  const line = (o: 'h' | 'v', r: number, c: number) => {
    const owner = (o === 'h' ? g.h : g.v)[r]![c]!;
    const x1 = PAD + c * GAP;
    const y1 = PAD + r * GAP;
    const x2 = o === 'h' ? x1 + GAP : x1;
    const y2 = o === 'h' ? y1 : y1 + GAP;
    const isLast = g.lastMove && g.lastMove.o === o && g.lastMove.r === r && g.lastMove.c === c;
    const label = `${o === 'h' ? 'Horizontal' : 'Vertical'} line, row ${r + 1}, column ${c + 1}${owner >= 0 ? ', drawn' : ''}`;
    return (
      <g key={`${o}${r}-${c}`}>
        {owner >= 0 ? (
          <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={SEAT_STROKE[owner]} strokeWidth={isLast ? 7 : 5} strokeLinecap="round" className={isLast ? 'draw-in' : undefined} style={{ ['--len' as string]: GAP }} />
        ) : (
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--ink)"
            strokeOpacity={0.08}
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray="2 8"
          />
        )}
        {owner < 0 && can && (
          <line
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--hi)"
            strokeOpacity={0}
            strokeWidth={22}
            strokeLinecap="round"
            className="cursor-pointer hover:stroke-opacity-100 focus:stroke-opacity-100 focus:outline-none"
            tabIndex={0}
            role="button"
            aria-label={label}
            onClick={() => void act({ type: 'line', o, r, c })}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), void act({ type: 'line', o, r, c }))}
          />
        )}
      </g>
    );
  };
  return (
    <div className="space-y-6">
      <PlayerStrip
        snap={snap}
        me={me}
        ids={g.players}
        colors={Object.fromEntries(g.players.map((p, i) => [p, SEAT_COLORS[i]!]))}
        scores={Object.fromEntries(g.players.map((p, i) => [p, g.scores[i]]))}
      />
      <TurnBanner snap={snap} me={me} yourTurn="Your turn — draw a line" total={g.turnSeconds || undefined} />
      <div className="flex justify-center">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-[min(94vw,34rem)] touch-manipulation" role="group" aria-label="Dots and boxes grid">
          {g.boxes.map((row, r) =>
            row.map((owner, c) =>
              owner >= 0 ? (
                <g key={`b${r}-${c}`} className="stamp">
                  <rect x={PAD + c * GAP + 5} y={PAD + r * GAP + 5} width={GAP - 10} height={GAP - 10} rx={6} fill={SEAT_STROKE[owner]} fillOpacity={0.22} />
                  <text x={PAD + c * GAP + GAP / 2} y={PAD + r * GAP + GAP / 2 + 9} textAnchor="middle" fontFamily="var(--font-hand)" fontSize="28" fontWeight="700" fill={SEAT_STROKE[owner]}>
                    {marks[g.players[owner]!] ? '' : (playerById(snap, g.players[owner]!)?.displayName ?? '?')[0]?.toUpperCase()}
                  </text>
                  {marks[g.players[owner]!] && <Mark e={marks[g.players[owner]!]!} x={PAD + c * GAP + GAP / 2} y={PAD + r * GAP + GAP / 2} s={GAP * 0.68} />}
                </g>
              ) : null,
            ),
          )}
          {g.h.map((row, r) => row.map((_, c) => line('h', r, c)))}
          {g.v.map((row, r) => row.map((_, c) => line('v', r, c)))}
          {Array.from({ length: g.rows + 1 }, (_, r) =>
            Array.from({ length: g.cols + 1 }, (_, c) => <circle key={`d${r}-${c}`} cx={PAD + c * GAP} cy={PAD + r * GAP} r={5} fill="var(--ink)" />),
          )}
        </svg>
      </div>
      <p className="text-center text-sm text-ink-3">Close a box to claim it and go again.</p>
    </div>
  );
}
