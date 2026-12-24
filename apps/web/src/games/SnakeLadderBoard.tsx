import { useMemo } from 'react';
import { motion } from 'framer-motion';
import type { SnakeLadderState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { Die, diceSkin, nameOf, useWalk } from './kit';
import { emblems } from '@/components/Gear';
import { Mark } from '@/components/Sticker';
import { spring } from '@/lib/motion';

const C = 60; // cell size in SVG units
const PAD = 26; // the wooden frame
const K = '#17204a';
/** Printed squares, like the back of an old Ludo board. */
const TILES = ['#fff6e0', '#ffd98a', '#ffb3a1', '#a8d3ff', '#b5e6c1'];
const TOKENS = ['#2f63e6', '#e2473f', '#1f9a6a', '#f07b34', '#7450dd', '#d6336c'];
const TOKEN_BG = ['bg-[#2f63e6]', 'bg-[#e2473f]', 'bg-[#1f9a6a]', 'bg-[#f07b34]', 'bg-[#7450dd]', 'bg-[#d6336c]'];
const SCALES: [string, string][] = [['#1f9a6a', '#ffd23f'], ['#e2473f', '#ffe48f'], ['#7450dd', '#b8a0ff'], ['#f07b34', '#fff6e0'], ['#0f7d8c', '#8fe3e0'], ['#d6336c', '#ffc2d8']];

/** Square 1 is bottom-left; rows snake back and forth up the board. */
export function cellXY(n: number): [number, number] {
  const i = n - 1;
  const row = Math.floor(i / 10);
  const col = row % 2 === 0 ? i % 10 : 9 - (i % 10);
  return [col * C + C / 2, (9 - row) * C + C / 2];
}

/** A proper snake: tapering, curling body with bands, a head that looks back at you and a tongue. */
function Snake({ from, to, look }: { from: number; to: number; look: number }) {
  const s = useMemo(() => {
    const [x1, y1] = cellXY(from);
    const [x2, y2] = cellXY(to);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / len, (y2 - y1) / len];
    const waves = Math.max(1, Math.round(len / 125));
    const amp = Math.min(25, 9 + len / 17);
    const side = look % 2 ? 1 : -1;
    const at = (t: number): [number, number] => {
      // Straight out of the head and into the tail, curling in between.
      const off = Math.sin(t * Math.PI * 2 * waves) * amp * side * Math.min(1, t * 5) * Math.min(1, (1 - t) * 3);
      return [x1 + ux * len * t - uy * off, y1 + uy * len * t + ux * off];
    };
    const steps = Math.ceil(len / 7);
    const wide = (t: number) => (t < 0.12 ? 7.5 + t * 25 : 10.5 * (1 - ((t - 0.12) / 0.88) ** 1.7) + 1.4);
    const l: string[] = [];
    const r: string[] = [];
    const spine: { x: number; y: number; a: number; w: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const [x, y] = at(t);
      const [nx, ny] = at(Math.min(1, t + 0.01));
      const [px, py] = at(Math.max(0, t - 0.01));
      const a = Math.atan2(ny - py, nx - px);
      const w = wide(t);
      l.push(`${(x - Math.sin(a) * w).toFixed(1)} ${(y + Math.cos(a) * w).toFixed(1)}`);
      r.unshift(`${(x + Math.sin(a) * w).toFixed(1)} ${(y - Math.cos(a) * w).toFixed(1)}`);
      spine.push({ x, y, a: (a * 180) / Math.PI, w });
    }
    return { body: `M${l.join('L')}L${r.join('L')}Z`, spine };
  }, [from, to, look]);
  const [skin, band] = SCALES[look % SCALES.length]!;
  const head = s.spine[0]!;
  return (
    <g>
      <path d={s.body} transform="translate(3 5)" fill={K} opacity=".18" />
      <path d={s.body} fill={skin} stroke={K} strokeWidth="3" strokeLinejoin="round" />
      {s.spine.filter((_, i) => i > 3 && i % 4 === 0 && i < s.spine.length - 2).map((p, i) => <ellipse key={i} cx={p.x} cy={p.y} rx="4.2" ry={p.w * 0.72} fill={band} transform={`rotate(${p.a} ${p.x} ${p.y})`} />)}
      <g transform={`translate(${head.x} ${head.y}) rotate(${head.a})`}>
        <path className="sl-tongue" d="M-13 0h-10m0 0l-6 -4m6 4l-6 4" stroke="#e2473f" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        <path d="M14 -9Q0 -17 -11 -9Q-18 0 -11 9Q0 17 14 9z" fill={skin} stroke={K} strokeWidth="3" strokeLinejoin="round" />
        <path d="M8 -7Q-1 -11 -8 -6" stroke={band} strokeWidth="3" fill="none" strokeLinecap="round" />
        {[-6.5, 6.5].map((y) => <g key={y}><circle cx="-3" cy={y} r="4.6" fill="#fff" stroke={K} strokeWidth="1.8" /><circle cx="-4.4" cy={y} r="2.1" fill={K} /></g>)}
      </g>
    </g>
  );
}

/** Wooden ladder with nails and a shadow. */
function Ladder({ from, to }: { from: number; to: number }) {
  const [x1, y1] = cellXY(from);
  const [x2, y2] = cellXY(to);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const a = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  const rungs = Math.max(2, Math.round((len - 14) / 24));
  const L = len + 16;
  const wood = (
    <>
      {Array.from({ length: rungs }, (_, i) => <rect key={i} x={(L * (i + 0.5)) / rungs - 3.5} y="-12" width="7" height="24" rx="2" fill="#e5b06a" stroke={K} strokeWidth="2.4" />)}
      {[-15.5, 8.5].map((y) => <rect key={y} x="0" y={y} width={L} height="7" rx="3.5" fill="#c98a4b" stroke={K} strokeWidth="2.6" />)}
      {[-12, 12].map((y) => <path key={y} d={`M8 ${y}H${L - 10}`} stroke="#f0c98f" strokeWidth="1.6" strokeLinecap="round" opacity=".9" />)}
      {[-12, 12].flatMap((y) => Array.from({ length: rungs }, (_, i) => <circle key={`${y}${i}`} cx={(L * (i + 0.5)) / rungs} cy={y} r="1.5" fill={K} />))}
    </>
  );
  return (
    <g transform={`translate(${x1} ${y1}) rotate(${a}) translate(-8 0)`}>
      <rect x="4" y="-9" width={L} height="25" rx="6" fill={K} opacity=".14" />
      {wood}
    </g>
  );
}

/** Counts the roll out square by square, then climbs the ladder or slides down the snake. */
function Pawn({ pos, move, dx, dy, fill, emblem, title, turn }: { pos: number; move: SnakeLadderState['last']; dx: number; dy: number; fill: string; emblem?: string; title: string; turn: boolean }) {
  const { at, walking } = useWalk(pos, (from, to) => {
    if (!move || move.to !== to || move.from !== from) return [to];
    const up = Math.min(100, move.from + move.roll);
    const out = Array.from({ length: up - from }, (_, i) => from + i + 1);
    for (let n = 99; move.bounced && n >= move.landed; n--) out.push(n);
    return move.landed === to ? out : [...out, to];
  });
  const [x, y] = cellXY(Math.max(1, at));
  return (
    <motion.g initial={false} animate={{ x: x + dx, y: y + dy, scale: walking ? 1.3 : 1 }} transition={spring.snap}>
      <ellipse cy="15" rx="13" ry="5" fill={K} opacity=".28" />
      {turn && !walking && <motion.circle initial={{ r: 16, opacity: 0.9 }} fill="none" stroke={fill} strokeWidth="3.5" animate={{ r: [16, 24], opacity: [0.9, 0] }} transition={{ repeat: Infinity, duration: 1.3 }} />}
      <path d="M-12 15Q-11 5 -5 1A9.5 9.5 0 1 1 5 1Q11 5 12 15Q0 20 -12 15z" fill={fill} stroke={K} strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M-5 -10q2 -4 6 -4" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" opacity=".8" />
      {emblem && <Mark e={emblem} s={30} y={-3} />}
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
  const S = C * 10;
  const board = useMemo(
    () => (
      <>
        <rect x={-PAD} y={-PAD} width={S + PAD * 2} height={S + PAD * 2} rx="26" fill="#a5602f" />
        <rect x={-PAD + 7} y={-PAD + 7} width={S + PAD * 2 - 14} height={S + PAD * 2 - 14} rx="20" fill="none" stroke="#d99a5b" strokeWidth="3" />
        {[[-13, -13], [S + 13, -13], [-13, S + 13], [S + 13, S + 13]].map(([x, y], i) => <g key={i}><circle cx={x} cy={y} r="6.5" fill="#ffd23f" stroke={K} strokeWidth="2.4" /><path d={`M${x! - 3} ${y! - 3}l6 6`} stroke={K} strokeWidth="2" /></g>)}
        {Array.from({ length: 100 }, (_, i) => {
          const n = i + 1;
          const [x, y] = cellXY(n);
          const [l, t] = [x - C / 2, y - C / 2];
          return (
            <g key={n}>
              <rect x={l} y={t} width={C} height={C} fill={n === 100 ? '#ffd23f' : TILES[(l / C + (t / C) * 2) % 5]} stroke={K} strokeWidth="1.6" />
              <text x={l + 6} y={t + 17} fontSize="14" fontWeight="800" fill={K} opacity=".78" style={{ fontFamily: 'var(--font-display)' }}>{n}</text>
            </g>
          );
        })}
        <Mark e="🏆" x={cellXY(100)[0] + 4} y={cellXY(100)[1] + 5} s={44} />
        <Mark e="🏁" x={cellXY(1)[0] + 5} y={cellXY(1)[1] + 7} s={32} />
        {jumps.filter(([a, b]) => b > a).map(([a, b]) => <Ladder key={a} from={a} to={b} />)}
        {jumps.filter(([a, b]) => b < a).map(([a, b], i) => <Snake key={a} from={a} to={b} look={i} />)}
        <rect width={S} height={S} fill="none" stroke={K} strokeWidth="4" />
      </>
    ),
    [JSON.stringify(g.jumps)], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Tokens sharing a square stand side by side; alone, they stand in the middle.
  const spot = (p: string): [number, number] => {
    const here = g.order.filter((o) => g.pos[o] === g.pos[p] && !g.left.includes(o));
    if (here.length < 2) return [0, 0];
    const i = here.indexOf(p);
    return [[-14, 14, -14, 14, 0, 0][i]!, [-9, -9, 11, 11, -2, 14][i]!];
  };
  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.order} colors={Object.fromEntries(g.order.map((p, i) => [p, TOKEN_BG[i % 6]!]))} scores={Object.fromEntries(g.order.map((p) => [p, g.pos[p] || '–']))} />
      <TurnBanner snap={snap} me={me} yourTurn="Your roll!" total={g.cfg.turnSeconds || undefined} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_16rem]">
        <svg viewBox={`${-PAD - 2} ${-PAD - 2} ${S + PAD * 2 + 4} ${S + PAD * 2 + 10}`} className="mx-auto w-full max-w-[min(94vw,40rem)] drop-shadow-[0_8px_0_#6e3d1b]" role="img" aria-label="Snakes and ladders board">
          {board}
          {g.order.map((p, i) => {
            const pos = g.pos[p] ?? 0;
            if (!pos || g.left.includes(p)) return null;
            const [dx, dy] = spot(p);
            return <Pawn key={p} pos={pos} move={last?.player === p ? last : null} dx={dx} dy={dy} fill={TOKENS[i % 6]!} emblem={marks[p]} title={`${nameOf(g.names, p)} on ${pos}`} turn={p === current && !g.winner} />;
          })}
        </svg>
        <aside className="order-first flex flex-wrap items-center justify-center gap-3 lg:order-none lg:flex-col lg:gap-4">
          <Die value={last?.roll ?? null} rollKey={g.log.length} size={76} skin={diceSkin(snap, last?.player ?? current)} />
          <Button size="lg" variant="highlight" disabled={!myTurn} loading={pending && myTurn} onClick={() => void act({ type: 'roll' })} className="min-w-40 flex-1 lg:w-full lg:flex-none">
            {myTurn ? 'Roll the die' : `${nameOf(g.names, current)}’s turn`}
          </Button>
          {last && (
            <motion.p key={g.log.length} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="w-full rounded-2xl bg-paper-3 px-4 py-3 text-center text-ink-2" aria-live="polite">
              <b className="text-ink">{nameOf(g.names, last.player)}</b> rolled {last.roll}
              {last.auto && ' (auto)'} and went {last.from ? `from ${last.from} to ${last.landed}` : `to ${last.landed}`}
              {last.bounced && ', bouncing back off 100'}.
              {last.via === 'ladder' && <span className="block font-bold text-good">Up the ladder to {last.to}!</span>}
              {last.via === 'snake' && <span className="block font-bold text-bad">Bitten! Down to {last.to}.</span>}
            </motion.p>
          )}
          <p className="hidden text-center text-sm text-ink-3 lg:block">
            {g.cfg.exactFinish ? 'Land exactly on 100 to win.' : 'Reach 100 to win.'} {g.cfg.sixRollsAgain && 'A 6 rolls again; three 6s in a row forfeit the turn.'}
          </p>
          {/* The race so far. */}
          <ul className="hidden w-full space-y-2.5 text-sm lg:block" aria-label="Positions">
            {[...g.order].sort((a, b) => (g.pos[b] ?? 0) - (g.pos[a] ?? 0)).map((p) => (
              <motion.li key={p} layout transition={spring.settle}>
                <p className="flex justify-between gap-2 font-semibold"><span className="truncate">{nameOf(g.names, p)}</span><span>{g.left.includes(p) ? 'left' : g.pos[p] || 'start'}</span></p>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-rule"><motion.div className="h-full rounded-full" style={{ background: TOKENS[seat(p) % 6] }} initial={false} animate={{ width: `${Math.max(2, g.pos[p] ?? 0)}%` }} /></div>
              </motion.li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
