import { motion } from 'framer-motion';
import type { SnakeLadderState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, SEAT_COLORS, SEAT_STROKE, TurnBanner, type BoardProps } from './common';
import { Die, diceSkin, nameOf, useWalk } from './kit';
import { emblems } from '@/components/Gear';
import { spring } from '@/lib/motion';

const C = 50; // cell size in SVG units

/** Square 1 is bottom-left; rows snake back and forth up the board. */
export function cellXY(n: number): [number, number] {
  const i = n - 1;
  const row = Math.floor(i / 10);
  const col = row % 2 === 0 ? i % 10 : 9 - (i % 10);
  return [col * C + C / 2, (9 - row) * C + C / 2];
}

function Snake({ from, to }: { from: number; to: number }) {
  const [x1, y1] = cellXY(from);
  const [x2, y2] = cellXY(to);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const nx = -(y2 - y1) * 0.25;
  const ny = (x2 - x1) * 0.25;
  const d = `M${x1},${y1} Q${mx + nx},${my + ny} ${mx},${my} T${x2},${y2}`;
  return (
    <g>
      <path d={d} fill="none" stroke="var(--c-red)" strokeWidth={9} strokeLinecap="round" opacity={0.85} />
      <path d={d} fill="none" stroke="var(--paper-2)" strokeWidth={2} strokeLinecap="round" strokeDasharray="1 9" />
      <circle cx={x1} cy={y1} r={8} fill="var(--c-red)" />
      <circle cx={x1 - 3} cy={y1 - 2} r={1.6} fill="var(--paper-2)" />
      <circle cx={x1 + 3} cy={y1 - 2} r={1.6} fill="var(--paper-2)" />
    </g>
  );
}

function Ladder({ from, to }: { from: number; to: number }) {
  const [x1, y1] = cellXY(from);
  const [x2, y2] = cellXY(to);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const px = -uy * 7;
  const py = ux * 7;
  const rungs = Math.max(2, Math.floor(len / 16));
  return (
    <g stroke="var(--c-green)" strokeWidth={3} strokeLinecap="round">
      <line x1={x1 + px} y1={y1 + py} x2={x2 + px} y2={y2 + py} />
      <line x1={x1 - px} y1={y1 - py} x2={x2 - px} y2={y2 - py} />
      {Array.from({ length: rungs }, (_, i) => {
        const t = (i + 0.5) / rungs;
        const cx = x1 + (x2 - x1) * t;
        const cy = y1 + (y2 - y1) * t;
        return <line key={i} x1={cx + px} y1={cy + py} x2={cx - px} y2={cy - py} strokeWidth={2.4} />;
      })}
    </g>
  );
}

/** Counts the roll out square by square, then climbs the ladder or slides down the snake. */
function Pawn({ pos, move, dx, dy, fill, emblem, title }: { pos: number; move: SnakeLadderState['last']; dx: number; dy: number; fill: string; emblem?: string; title: string }) {
  const { at, walking } = useWalk(pos, (from, to) => {
    if (!move || move.to !== to || move.from !== from) return [to];
    const up = Math.min(100, move.from + move.roll);
    const out = Array.from({ length: up - from }, (_, i) => from + i + 1);
    for (let n = 99; move.bounced && n >= move.landed; n--) out.push(n);
    return move.landed === to ? out : [...out, to];
  });
  const [x, y] = cellXY(Math.max(1, at));
  return (
    <motion.g initial={false} animate={{ x: x + dx, y: y + dy, scale: walking ? 1.25 : 1 }} transition={spring.snap}>
      <circle r={11} fill={fill} stroke="var(--ink)" strokeWidth={2.5} />
      {emblem && <text y={5} textAnchor="middle" fontSize={13}>{emblem}</text>}
      <title>{title}</title>
    </motion.g>
  );
}

export default function SnakeLadderBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<SnakeLadderState>) {
  const current = g.order[g.turn]!;
  const myTurn = isPlayer && current === me && !g.winner;
  const seat = (id: string) => g.order.indexOf(id);
  const jumps = Object.entries(g.jumps).map(([a, b]) => [Number(a), b] as const);
  const last = g.last;
  const marks = emblems(snap, g.order);
  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.order} colors={Object.fromEntries(g.order.map((p, i) => [p, SEAT_COLORS[i % 4]!]))} scores={Object.fromEntries(g.order.map((p) => [p, g.pos[p] || '–']))} />
      <TurnBanner snap={snap} me={me} yourTurn="Your roll!" total={g.cfg.turnSeconds || undefined} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_16rem]">
        <svg viewBox={`0 0 ${C * 10} ${C * 10}`} className="mx-auto w-full max-w-[min(94vw,36rem)] rounded-2xl border-2 border-ink/70 bg-paper-2" role="img" aria-label="Snakes and ladders board">
          {Array.from({ length: 100 }, (_, i) => {
            const n = i + 1;
            const [x, y] = cellXY(n);
            const shade = (Math.floor(i / 10) + i) % 2 === 0;
            return (
              <g key={n}>
                <rect x={x - C / 2} y={y - C / 2} width={C} height={C} fill={shade ? 'var(--paper-3)' : 'transparent'} />
                <text x={x - C / 2 + 4} y={y - C / 2 + 13} fontSize={11} fontWeight={700} fill="var(--ink-3)">{n}</text>
              </g>
            );
          })}
          {jumps.filter(([a, b]) => b > a).map(([a, b]) => <Ladder key={a} from={a} to={b} />)}
          {jumps.filter(([a, b]) => b < a).map(([a, b]) => <Snake key={a} from={a} to={b} />)}
          {g.order.map((p, i) => {
            const pos = g.pos[p] ?? 0;
            if (!pos || g.left.includes(p)) return null;
            const off = [[-9, -6], [9, -6], [-9, 9], [9, 9]][i % 4]!;
            return <Pawn key={p} pos={pos} move={last?.player === p ? last : null} dx={off[0]!} dy={off[1]!} fill={SEAT_STROKE[i % 4]!} emblem={marks[p]} title={`${nameOf(g.names, p)} on ${pos}`} />;
          })}
        </svg>
        <aside className="order-first flex flex-wrap items-center justify-center gap-3 lg:order-none lg:flex-col lg:gap-4">
          <Die value={last?.roll ?? null} rollKey={g.log.length} size={64} skin={diceSkin(snap, last?.player ?? current)} />
          <Button size="lg" variant="highlight" disabled={!myTurn} loading={pending && myTurn} onClick={() => void act({ type: 'roll' })} className="min-w-40 flex-1 lg:w-full lg:flex-none">
            {myTurn ? 'Roll the die' : `${nameOf(g.names, current)}’s turn`}
          </Button>
          {last && (
            <p className="w-full text-center text-ink-2" aria-live="polite">
              <b>{nameOf(g.names, last.player)}</b> rolled {last.roll}
              {last.auto && ' (auto)'} — {last.from || 'start'} → {last.landed}
              {last.bounced && ', bounced back'}
              {last.via === 'ladder' && <span className="font-semibold text-good"> · up a ladder to {last.to}!</span>}
              {last.via === 'snake' && <span className="font-semibold text-bad"> · bitten! down to {last.to}</span>}
            </p>
          )}
          <p className="hidden text-center text-sm text-ink-3 lg:block">
            {g.cfg.exactFinish ? 'Land exactly on 100 to win.' : 'Reach 100 to win.'} {g.cfg.sixRollsAgain && 'A 6 rolls again; three 6s in a row forfeit the turn.'}
          </p>
          <ul className="hidden w-full space-y-1 text-sm lg:block" aria-label="Positions">
            {g.order.map((p) => (
              <li key={p} className="flex justify-between">
                <span className="flex items-center gap-2"><span className={`size-3 rounded-full ${SEAT_COLORS[seat(p) % 4]}`} />{nameOf(g.names, p)}</span>
                <span className="font-semibold">{g.left.includes(p) ? 'left' : g.pos[p] || 'start'}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
