import { Mark } from '@/components/Sticker';
import { memo } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { HOME, LUDO_SAFE, LUDO_START, absSquare, type LudoColour, type LudoState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { Die, diceSkin, nameOf, useWalk } from './kit';
import { emblems } from '@/components/Gear';
import { spring } from '@/lib/motion';

const U = 40; // grid unit
const RIM = 13; // margin around the squares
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
const FINISH: Record<LudoColour, XY> = { red: [6.55, 7.5], green: [7.5, 6.55], yellow: [8.45, 7.5], blue: [7.5, 8.45] };
/** Where tokens stand together: side by side, or two by two (grid units from the middle of the square). */
const HUDDLE: XY[][] = [[[0, 0]], [[-0.22, 0], [0.22, 0]], [[-0.22, -0.16], [0.22, -0.16], [0, 0.2]], [[-0.22, -0.18], [0.22, -0.18], [-0.22, 0.2], [0.22, 0.2]]];
const BG: Record<LudoColour, string> = { red: 'bg-c-red', green: 'bg-c-green', yellow: 'bg-c-yellow', blue: 'bg-c-blue' };

/** The board is printed card, so it looks the same on the notebook and the chalkboard. */
const INK = '#1e2b5c';
const CARD = '#fffaf0';
const LINE = '#cfc4ab';
const FILL: Record<LudoColour, string> = { red: '#e8544c', green: '#3fae7a', yellow: '#f5c842', blue: '#4f7cff' };
const DARK: Record<LudoColour, string> = { red: '#b2312b', green: '#247a52', yellow: '#b98a10', blue: '#2b50c4' };
const PALE: Record<LudoColour, string> = { red: '#fbdcd9', green: '#d3efe1', yellow: '#fdf0c4', blue: '#dbe5ff' };
const COLOURS = Object.keys(YARD) as LudoColour[];
/** Arrow on each start square, pointing the way out (degrees). */
const OUT: Record<LudoColour, number> = { red: 0, green: 90, yellow: 180, blue: 270 };

const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.45 : r;
    return `${(cx + Math.cos(a) * q).toFixed(1)},${(cy + Math.sin(a) * q).toFixed(1)}`;
  }).join(' ');

/** Everything that never moves. `seated` colours are in play; the others stay pale. */
const Card = memo(function Card({ seated }: { seated: string }) {
  const on = new Set(seated.split(','));
  return (
    <g>
      <rect x={-RIM} y={-RIM} width={15 * U + 2 * RIM} height={15 * U + 2 * RIM} rx="30" fill={CARD} />
      {COLOURS.map((c) => {
        const [x, y] = YARD[c];
        const live = on.has(c);
        return (
          <g key={c}>
            <rect x={x * U + 2} y={y * U + 2} width={6 * U - 4} height={6 * U - 4} rx="22" fill={live ? FILL[c] : PALE[c]} stroke={live ? DARK[c] : LINE} strokeWidth="3" />
            <rect x={(x + 0.95) * U} y={(y + 0.95) * U} width={4.1 * U} height={4.1 * U} rx="20" fill={CARD} stroke={live ? DARK[c] : LINE} strokeWidth="3" />
            {[0, 1, 2, 3].map((i) => {
              const [cx, cy] = yardSpot(c, i);
              return <circle key={i} cx={cx * U} cy={cy * U} r={U * 0.62} fill={PALE[c]} stroke={live ? FILL[c] : LINE} strokeWidth="3" />;
            })}
          </g>
        );
      })}
      {TRACK.map(([x, y], i) => {
        const start = COLOURS.find((c) => LUDO_START[c] === i);
        const [cx, cy] = [(x + 0.5) * U, (y + 0.5) * U];
        return (
          <g key={i}>
            <rect x={x * U + 1.5} y={y * U + 1.5} width={U - 3} height={U - 3} rx="7" fill={start ? FILL[start] : '#fff'} stroke={start ? DARK[start] : LINE} strokeWidth="2" />
            {start && <path d="M-9 0H7M1 -7L8 0L1 7" transform={`translate(${cx} ${cy}) rotate(${OUT[start]})`} fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />}
            {LUDO_SAFE.has(i) && !start && <polygon points={star(cx, cy + 1, 13)} fill="#e6dcc3" stroke="#a8997a" strokeWidth="2" strokeLinejoin="round" />}
          </g>
        );
      })}
      {COLOURS.map((c) => HOME_COL[c].map(([x, y], i) => <rect key={`${c}${i}`} x={x * U + 1.5} y={y * U + 1.5} width={U - 3} height={U - 3} rx="7" fill={FILL[c]} stroke={DARK[c]} strokeWidth="2" />))}
      {/* Home */}
      <g stroke={CARD} strokeWidth="4" strokeLinejoin="round">
        <polygon points={`${6 * U + 2},${6 * U + 2} ${9 * U - 2},${6 * U + 2} ${7.5 * U},${7.5 * U}`} fill={FILL.green} />
        <polygon points={`${9 * U - 2},${6 * U + 2} ${9 * U - 2},${9 * U - 2} ${7.5 * U},${7.5 * U}`} fill={FILL.yellow} />
        <polygon points={`${6 * U + 2},${9 * U - 2} ${9 * U - 2},${9 * U - 2} ${7.5 * U},${7.5 * U}`} fill={FILL.blue} />
        <polygon points={`${6 * U + 2},${6 * U + 2} ${6 * U + 2},${9 * U - 2} ${7.5 * U},${7.5 * U}`} fill={FILL.red} />
      </g>
      <rect x={2 - RIM} y={2 - RIM} width={15 * U + 2 * RIM - 4} height={15 * U + 2 * RIM - 4} rx="28" fill="none" stroke={INK} strokeWidth="4" />
    </g>
  );
});

/** A turned wooden pawn, standing on its square: base, body, and a round head that carries the player's emblem. */
const Pawn = memo(function Pawn({ colour, mark }: { colour: LudoColour; mark?: string }) {
  return (
    <g>
      <ellipse cx="0" cy="12" rx="15" ry="5" fill="#000" opacity=".18" />
      <path d="M-13 10 C-13 4 -6 3 -5 -6 L5 -6 C6 3 13 4 13 10 C13 15 -13 15 -13 10 Z" fill={FILL[colour]} stroke={DARK[colour]} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="0" cy="-10" r="11.5" fill={mark ? CARD : FILL[colour]} stroke={DARK[colour]} strokeWidth="2.5" />
      {mark ? <Mark e={mark} s={19} y={-10} /> : <circle cx="-3.5" cy="-13.5" r="3" fill="#fff" opacity=".75" />}
    </g>
  );
});

function yardSpot(c: LudoColour, i: number): XY {
  const [x, y] = YARD[c];
  return [x + 2.05 + (i % 2) * 1.9, y + 2.05 + Math.floor(i / 2) * 1.9];
}

/** Cell centre (in grid units) for a token at relative progress p. */
function tokenCell(colour: LudoColour, p: number, i: number): XY {
  if (p === -1) return yardSpot(colour, i);
  if (p === HOME) return FINISH[colour];
  if (p > 50) return HOME_COL[colour][p - 51]!;
  return TRACK[absSquare(colour, p)]!;
}

/** Forward moves count out square by square; being cut slides straight back to the yard. */
const steps = (from: number, to: number) => (to > from && from >= 0 ? Array.from({ length: to - from }, (_, i) => from + i + 1) : [to]);

function Walker({ colour, index, progress, k, n, children, ...rest }: { colour: LudoColour; index: number; progress: number; /** Place among the `n` tokens standing here. */ k: number; n: number } & React.ComponentProps<typeof motion.g>) {
  const { at, walking } = useWalk(progress, steps);
  const [cx, cy] = tokenCell(colour, at, index);
  const c = at === -1 || at === HOME ? 0 : 0.5;
  const [ox, oy] = walking ? [0, 0] : HUDDLE[Math.min(n, 4) - 1]![Math.min(k, 3)]!;
  const size = walking ? 1.12 : n > 2 ? 0.66 : n > 1 ? 0.76 : at === -1 ? 1.05 : 0.95;
  return (
    <motion.g {...rest} initial={false} animate={{ x: (cx + c + ox) * U, y: (cy + c + oy) * U, scale: size }} transition={spring.snap}>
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
      return { colour: st.colour, player: st.player, i, p, cx, cy, k, key };
    }),
  );
  // Those lower on the board stand in front.
  placed.sort((a, b) => a.cy - b.cy || a.k - b.k);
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
        <svg viewBox={`${-RIM} ${-RIM} ${U * 15 + 2 * RIM} ${U * 15 + 2 * RIM}`} className="mx-auto w-full max-w-[min(94vw,38rem)] rounded-[4.4%] shadow-ink" role="group" aria-label="Ludo board">
          <Card seated={g.seats.map((x) => x.colour).join()} />
          {/* Whose turn: their corner is outlined. */}
          {g.phase !== 'done' && <rect key={seat.colour} x={YARD[seat.colour][0] * U + 2} y={YARD[seat.colour][1] * U + 2} width={6 * U - 4} height={6 * U - 4} rx="22" fill="none" stroke={INK} strokeWidth="7" className="animate-pulse" />}
          {/* Where each token you can move would land. */}
          {canMove && g.dice && g.legal.map((i) => {
            const p = g.tokens[seat.colour][i]!;
            const [x, y] = tokenCell(seat.colour, p === -1 ? 0 : p + g.dice!, i);
            const c = p !== -1 && p + g.dice! === HOME ? 0 : 0.5;
            return <circle key={i} cx={(x + c) * U} cy={(y + c) * U} r={U * 0.4} fill={INK} fillOpacity=".12" stroke={INK} strokeWidth="3" strokeDasharray="6 5" />;
          })}
          {placed.map((t) => {
            const movable = canMove && t.player === me && g.legal.includes(t.i);
            const moveIt = () => movable && void act({ type: 'move', token: t.i });
            return (
              <Walker
                key={`${t.colour}${t.i}`}
                colour={t.colour}
                index={t.i}
                progress={t.p}
                k={t.k}
                n={stacks.get(t.key)!}
                onClick={moveIt}
                role={movable ? 'button' : undefined}
                tabIndex={movable ? 0 : undefined}
                aria-label={movable ? `Move ${t.colour} token ${t.i + 1}` : undefined}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), moveIt())}
                className={clsx(movable && 'cursor-pointer focus:outline-none')}
              >
                {movable && <circle r={U * 0.62} cy="2" fill="#ffd83f" stroke={INK} strokeWidth={3} className="animate-pulse" />}
                <g className={movable ? 'token-hop' : undefined}><Pawn colour={t.colour} mark={marks[t.player]} /></g>
              </Walker>
            );
          })}
        </svg>
        <aside className="flex flex-wrap items-center justify-center gap-3 lg:flex-col lg:gap-4">
          <div className={clsx('rounded-2xl border-2 border-[var(--edge)] p-2.5 shadow-[0_3px_0_var(--edge)]', BG[seat.colour])}>
            <Die value={g.dice ?? last?.dice ?? null} rollKey={`${g.turn}-${last?.dice}-${g.last?.to}-${g.sixes}`} size={60} skin={diceSkin(snap, last?.player ?? seat.player)} />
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
