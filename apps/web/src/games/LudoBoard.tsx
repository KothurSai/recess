import { Mark } from '@/components/Sticker';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { HOME, LUDO_SAFE, LUDO_START, absSquare, type LudoColour, type LudoState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { Die, diceSkin, nameOf, useWalk } from './kit';
import { emblems } from '@/components/Gear';
import { spring } from '@/lib/motion';

const U = 40; // grid unit
type XY = [number, number];

/** The 52 shared squares, clockwise from red's start (left arm). */
const TRACK: XY[] = [
  ...[1, 2, 3, 4, 5].map((c): XY => [c, 6]),
  ...[5, 4, 3, 2, 1, 0].map((r): XY => [6, r]),
  [7, 0], [8, 0],
  ...[1, 2, 3, 4, 5].map((r): XY => [8, r]),
  ...[9, 10, 11, 12, 13, 14].map((c): XY => [c, 6]),
  [14, 7], [14, 8],
  ...[13, 12, 11, 10, 9].map((c): XY => [c, 8]),
  ...[9, 10, 11, 12, 13, 14].map((r): XY => [8, r]),
  [7, 14], [6, 14],
  ...[13, 12, 11, 10, 9].map((r): XY => [6, r]),
  ...[5, 4, 3, 2, 1, 0].map((c): XY => [c, 8]),
  [0, 7], [0, 6],
];

const HOME_COL: Record<LudoColour, XY[]> = {
  red: [1, 2, 3, 4, 5].map((c) => [c, 7]),
  green: [1, 2, 3, 4, 5].map((r) => [7, r]),
  yellow: [13, 12, 11, 10, 9].map((c) => [c, 7]),
  blue: [13, 12, 11, 10, 9].map((r) => [7, r]),
};
const YARD: Record<LudoColour, XY> = { red: [0, 0], green: [9, 0], yellow: [9, 9], blue: [0, 9] };
const FINISH: Record<LudoColour, XY> = { red: [6.35, 7], green: [7, 6.35], yellow: [7.65, 7], blue: [7, 7.65] };
const FILL: Record<LudoColour, string> = { red: 'var(--c-red)', green: 'var(--c-green)', yellow: 'var(--c-yellow)', blue: 'var(--c-blue)' };
const BG: Record<LudoColour, string> = { red: 'bg-c-red', green: 'bg-c-green', yellow: 'bg-c-yellow', blue: 'bg-c-blue' };

/** Cell centre (in grid units) for a token at relative progress p. */
function tokenCell(colour: LudoColour, p: number, i: number): XY {
  if (p === -1) {
    const [x, y] = YARD[colour];
    return [x + 1.5 + (i % 2) * 3, y + 1.5 + Math.floor(i / 2) * 3];
  }
  if (p === HOME) return FINISH[colour];
  if (p > 50) return HOME_COL[colour][p - 51]!;
  return TRACK[absSquare(colour, p)]!;
}

/** Forward moves count out square by square; being cut slides straight back to the yard. */
const steps = (from: number, to: number) => (to > from && from >= 0 ? Array.from({ length: to - from }, (_, i) => from + i + 1) : [to]);

function Walker({ colour, index, progress, offset, children, ...rest }: { colour: LudoColour; index: number; progress: number; offset: number } & Omit<React.ComponentProps<typeof motion.g>, 'offset'>) {
  const { at, walking } = useWalk(progress, steps);
  const [cx, cy] = tokenCell(colour, at, index);
  const c = at === -1 || at === HOME ? 0 : 0.5;
  const o = walking ? 0 : offset;
  return (
    <motion.g {...rest} initial={false} animate={{ x: (cx + c) * U + o, y: (cy + c) * U - o, scale: walking ? 1.18 : 1 }} transition={spring.snap}>
      {children}
    </motion.g>
  );
}

export default function LudoBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<LudoState>) {
  const seat = g.seats[g.turn]!;
  const myTurn = isPlayer && seat.player === me && g.phase !== 'done';
  const canMove = myTurn && g.phase === 'move' && !pending;
  // Count tokens per cell so stacked tokens fan out.
  const stacks = new Map<string, number>();
  const placed = g.seats.flatMap((st) =>
    g.tokens[st.colour].map((p, i) => {
      const [cx, cy] = tokenCell(st.colour, p, i);
      const key = p === -1 ? `y${st.colour}${i}` : `${cx},${cy}`;
      const k = stacks.get(key) ?? 0;
      stacks.set(key, k + 1);
      return { colour: st.colour, player: st.player, i, p, cx, cy, k };
    }),
  );
  const last = g.lastRoll;
  const marks = emblems(snap, g.seats.map((x) => x.player));
  return (
    <div className="space-y-5">
      <PlayerStrip
        snap={snap}
        me={me}
        ids={g.seats.map((s) => s.player)}
        colors={Object.fromEntries(g.seats.map((s) => [s.player, BG[s.colour]]))}
        scores={Object.fromEntries(g.seats.map((s) => [s.player, `${g.tokens[s.colour].filter((p) => p === HOME).length}/4`]))}
      />
      <TurnBanner snap={snap} me={me} yourTurn={g.phase === 'roll' ? 'Roll the die' : 'Pick a token to move'} total={g.cfg.turnSeconds || undefined} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_15rem]">
        <svg viewBox={`0 0 ${U * 15} ${U * 15}`} className="mx-auto w-full max-w-[min(94vw,38rem)] rounded-2xl border-2 border-ink/70 bg-paper-2" role="group" aria-label="Ludo board">
          {(Object.keys(YARD) as LudoColour[]).map((c) => {
            const [x, y] = YARD[c];
            return (
              <g key={c}>
                <rect x={x * U} y={y * U} width={6 * U} height={6 * U} fill={FILL[c]} opacity={0.85} />
                <rect x={(x + 0.8) * U} y={(y + 0.8) * U} width={4.4 * U} height={4.4 * U} rx={14} fill="var(--paper-2)" />
                {[0, 1, 2, 3].map((i) => (
                  <circle key={i} cx={(x + 1.5 + (i % 2) * 3) * U} cy={(y + 1.5 + Math.floor(i / 2) * 3) * U} r={U * 0.55} fill={FILL[c]} opacity={0.25} />
                ))}
              </g>
            );
          })}
          {TRACK.map(([x, y], i) => {
            const start = (Object.keys(LUDO_START) as LudoColour[]).find((c) => LUDO_START[c] === i);
            return (
              <g key={i}>
                <rect x={x * U} y={y * U} width={U} height={U} fill={start ? FILL[start] : 'transparent'} fillOpacity={start ? 0.7 : 0} stroke="var(--ink)" strokeOpacity={0.35} />
                {LUDO_SAFE.has(i) && !start && <text x={(x + 0.5) * U} y={(y + 0.5) * U + 8} textAnchor="middle" fontSize={22} fill="var(--ink-3)">★</text>}
              </g>
            );
          })}
          {(Object.keys(HOME_COL) as LudoColour[]).map((c) => HOME_COL[c].map(([x, y], i) => <rect key={`${c}${i}`} x={x * U} y={y * U} width={U} height={U} fill={FILL[c]} fillOpacity={0.6} stroke="var(--ink)" strokeOpacity={0.35} />))}
          <polygon points={`${6 * U},${6 * U} ${9 * U},${6 * U} ${7.5 * U},${7.5 * U}`} fill={FILL.green} />
          <polygon points={`${9 * U},${6 * U} ${9 * U},${9 * U} ${7.5 * U},${7.5 * U}`} fill={FILL.yellow} />
          <polygon points={`${6 * U},${9 * U} ${9 * U},${9 * U} ${7.5 * U},${7.5 * U}`} fill={FILL.blue} />
          <polygon points={`${6 * U},${6 * U} ${6 * U},${9 * U} ${7.5 * U},${7.5 * U}`} fill={FILL.red} />
          {placed.map((t) => {
            const movable = canMove && t.player === me && g.legal.includes(t.i);
            const off = t.k * 7;
            const moveIt = () => movable && void act({ type: 'move', token: t.i });
            return (
              <Walker
                key={`${t.colour}${t.i}`}
                colour={t.colour}
                index={t.i}
                progress={t.p}
                offset={off}
                onClick={moveIt}
                role={movable ? 'button' : undefined}
                tabIndex={movable ? 0 : undefined}
                aria-label={movable ? `Move ${t.colour} token ${t.i + 1}` : undefined}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), moveIt())}
                className={clsx(movable && 'cursor-pointer focus:outline-none')}
              >
                {movable && <circle r={U * 0.5} fill="none" stroke="var(--hi)" strokeWidth={5} className="animate-pulse" />}
                <circle r={U * 0.34} fill={FILL[t.colour]} stroke="var(--ink)" strokeWidth={3} />
                {marks[t.player] ? <Mark e={marks[t.player]!} s={U * 0.74} /> : <circle r={U * 0.14} fill="var(--paper-2)" opacity={0.85} />}
              </Walker>
            );
          })}
        </svg>
        <aside className="order-first flex flex-wrap items-center justify-center gap-3 lg:order-none lg:flex-col lg:gap-4">
          <div className={clsx('rounded-3xl p-3', BG[seat.colour])}>
            <Die value={g.dice ?? last?.dice ?? null} rollKey={`${g.turn}-${last?.dice}-${g.last?.to}-${g.sixes}`} size={64} skin={diceSkin(snap, last?.player ?? seat.player)} />
          </div>
          <Button size="lg" variant="highlight" className="min-w-40 flex-1 lg:w-full lg:flex-none" disabled={!myTurn || g.phase !== 'roll'} loading={pending && myTurn} onClick={() => void act({ type: 'roll' })}>
            {myTurn ? (g.phase === 'roll' ? 'Roll' : 'Tap a glowing token') : `${nameOf(g.names, seat.player)} to play`}
          </Button>
          <p className="w-full text-center text-sm text-ink-2" aria-live="polite">
            {last && `${nameOf(g.names, last.player)} rolled ${last.dice}${last.passed ? ' — no move' : ''}. `}
            {g.last?.captured.length ? <b className="text-bad">{nameOf(g.names, g.last.player)} cut a token! </b> : null}
          </p>
          <p className="hidden text-center text-sm text-ink-3 lg:block">Roll a 6 to come out. Stars are safe. Sixes, cuts and reaching home roll again.</p>
        </aside>
      </div>
    </div>
  );
}
