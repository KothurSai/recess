import { Mark } from '@/components/Sticker';
import { useRef, useState } from 'react';
import { emblems } from '@/components/Gear';
import clsx from 'clsx';
import { LAGORI, type LagoriState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TEAM_LABEL, type BoardProps } from './common';
import { ArenaCaption, Joystick, fmtMs, nameOf, useArenaInput, useSmoothed } from './kit';

type View = LagoriState & { timeLeftMs: number | null };
const TEAM_FILL = ['var(--c-blue)', 'var(--c-orange)'];
const STONE_R = (i: number) => 30 - i * 3; // biggest at the bottom

export default function LagoriBoard({ game: g, snap, me, isPlayer, send, act, pending }: BoardProps<View>) {
  const mine = g.movers[me];
  const svg = useRef<SVGSVGElement>(null);
  const [aimAt, setAimAt] = useState<[number, number] | null>(null);
  const canMove = isPlayer && !!mine && !mine.out && g.phase === 'rebuild';
  const joy = useArenaInput(send, canMove);
  const targets: Record<string, { x: number; y: number }> = {};
  for (const m of Object.values(g.movers)) if (!m.out) targets[m.id] = m;
  targets.__ball = g.ball;
  const pos = useSmoothed(targets, 200);
  const isThrower = isPlayer && g.phase === 'aim' && g.thrower === me;
  const hasBall = canMove && g.ball.holder === me;
  const hitting = g.hitting;

  const local = (e: React.PointerEvent): [number, number] => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [p.x, p.y];
  };
  const throwAt = (to: [number, number]) => {
    const from = mine ? (pos[me] ?? [mine.x, mine.y]) : [0, 0];
    const angle = Math.atan2(to[1] - from[1]!, to[0] - from[0]!);
    if (isThrower) {
      const power = Math.min(1, Math.max(0.05, Math.hypot(to[0] - from[0]!, to[1] - from[1]!) / 900));
      void act({ type: 'throw', angle, power });
    } else if (hasBall) send({ type: 'throw', angle });
  };

  const stacked = g.stones.filter((s) => s.placed).length;
  const need = g.stones[g.stacked];
  const thrower = g.movers[g.thrower];
  const marks = emblems(snap, snap.players.map((p) => p.id));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {([0, 1] as const).map((t) => (
          <div key={t} className={clsx('rounded-2xl border-2 p-2 sm:p-3', hitting === t ? 'border-ink' : 'border-rule')}>
            <p className="flex items-center justify-between gap-1 font-display text-base font-bold sm:mb-2 sm:text-lg">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 max-sm:text-sm"><span className="size-3 shrink-0 rounded-full" style={{ background: TEAM_FILL[t] }} />{TEAM_LABEL[t]} <span className="text-xs font-semibold text-ink-3">{hitting === t ? 'hitting' : 'seeking'}</span></span>
              <span>{g.points[t]}</span>
            </p>
            <div className="hidden sm:block"><PlayerStrip snap={snap} me={me} ids={g.teams[t]} extra={(id) => (g.movers[id]?.out ? <span className="text-xs font-semibold text-bad">out</span> : g.ball.holder === id ? <span aria-label="has the ball">🎾</span> : null)} /></div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3" aria-live="polite">
        <p className="font-display text-lg font-bold sm:text-xl">
          {isThrower ? (
            <span className="hl">Your throw — click where to aim (further = harder). {g.attemptsLeft} left for your team</span>
          ) : g.phase === 'aim' ? (
            `${nameOf(g.names, g.thrower)} is aiming at the pile (${g.attemptsLeft} throws left)`
          ) : g.phase === 'rebuild' && mine && !mine.out ? (
            mine.team === hitting ? <span className="hl">Rebuild! Grab stone {g.stacked + 1} and carry it to the pile</span> : hasBall ? <span className="hl">Click a hitter to throw the ball at them</span> : <span className="hl">Grab the ball and get them out</span>
          ) : (
            g.message
          )}
        </p>
        <span className="font-display text-xl font-bold">{g.phase === 'rebuild' ? `${stacked}/7 · ${fmtMs(g.timeLeftMs)}` : `Round ${g.round + 1} of ${g.totalRounds}`}</span>
      </div>
      <div className="relative mx-auto max-w-[min(94vw,52rem)]">
        <svg
          ref={svg}
          viewBox={`0 0 ${LAGORI.w} ${LAGORI.h}`}
          className={clsx('w-full touch-none select-none rounded-2xl shadow-ink', (isThrower || hasBall) && 'cursor-crosshair')}
          role="img"
          aria-label="Lagori ground"
          onPointerMove={(e) => (isThrower || hasBall) && setAimAt(local(e))}
          onPointerLeave={() => setAimAt(null)}
          onPointerUp={(e) => (isThrower || hasBall) && !pending && throwAt(local(e))}
        >
          <rect width={LAGORI.w} height={LAGORI.h} fill="#d8c08f" />
          <circle cx={LAGORI.cx} cy={LAGORI.cy} r={LAGORI.pileR} fill="#c2a56d" stroke="#fff" strokeWidth="3" strokeDasharray="8 6" />
          <line x1={LAGORI.throwX + 40} y1="20" x2={LAGORI.throwX + 40} y2={LAGORI.h - 20} stroke="#fff" strokeWidth="4" strokeDasharray="12 10" />
          {/* The pile, drawn as a stack, plus scattered stones. */}
          {g.stones.filter((s) => s.placed).map((s, k) => (
            <ellipse key={s.i} cx={LAGORI.cx} cy={LAGORI.cy - k * 7} rx={STONE_R(s.i)} ry={STONE_R(s.i) * 0.45} fill="#8a8170" stroke="#4d473d" strokeWidth="2" />
          ))}
          {g.stones.filter((s) => !s.placed).map((s) => {
            const carried = Object.values(g.movers).find((m) => m.carrying === s.i);
            const p = carried ? pos[carried.id] ?? [s.x, s.y] : [s.x, s.y];
            return (
              <g key={s.i}>
                <ellipse cx={p[0]} cy={p[1]! - (carried ? 26 : 0)} rx={STONE_R(s.i)} ry={STONE_R(s.i) * 0.55} fill="#8a8170" stroke={need?.i === s.i ? '#ffe45c' : '#4d473d'} strokeWidth={need?.i === s.i ? 5 : 2} />
                <text x={p[0]} y={p[1]! - (carried ? 26 : 0) + 6} textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff">{s.i + 1}</text>
              </g>
            );
          })}
          {g.lastThrow && (g.phase === 'aim' || g.phase === 'scatter') && <line x1={g.lastThrow.from[0]} y1={g.lastThrow.from[1]} x2={g.lastThrow.to[0]} y2={g.lastThrow.to[1]} stroke={g.lastThrow.hit ? '#2e9a68' : '#e04a4f'} strokeWidth="3" strokeDasharray="6 8" />}
          {Object.values(g.movers).filter((m) => !m.out).map((m) => {
            const [x, y] = pos[m.id] ?? [m.x, m.y];
            return (
              <g key={m.id} transform={`translate(${x} ${y})`}>
                <circle r={LAGORI.r} fill={TEAM_FILL[m.team]} stroke={m.id === me ? '#ffe45c' : '#1e2b5c'} strokeWidth={m.id === me ? 6 : 3} />
                {marks[m.id] && <Mark e={marks[m.id]!} s={32} />}
                <text y="38" textAnchor="middle" fontSize="17" fontWeight="700" fill="#1e2b5c">{nameOf(g.names, m.id).slice(0, 8)}</text>
              </g>
            );
          })}
          {g.phase !== 'aim' && !g.ball.holder && <circle cx={pos.__ball?.[0] ?? g.ball.x} cy={pos.__ball?.[1] ?? g.ball.y} r="9" fill="#e9f26a" stroke="#1e2b5c" strokeWidth="2.5" />}
          {(isThrower || hasBall) && aimAt && mine && (
            <line x1={(pos[me] ?? [mine.x, mine.y])[0]} y1={(pos[me] ?? [mine.x, mine.y])[1]} x2={aimAt[0]} y2={aimAt[1]} stroke="#1e2b5c" strokeWidth="3" strokeDasharray="8 8" pointerEvents="none" />
          )}
          {g.phase === 'aim' && thrower && <circle cx={thrower.x} cy={thrower.y} r={LAGORI.r + 9} fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="5 5" />}
        </svg>
        {g.phase === 'scatter' && <ArenaCaption>{g.message}</ArenaCaption>}
        {g.phase === 'ready' && <ArenaCaption>Ready… rebuild!</ArenaCaption>}
        {g.phase === 'result' && <ArenaCaption>{g.message}</ArenaCaption>}
      </div>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-6">
        <Joystick onMove={joy} disabled={!canMove} />
        {hasBall && <Button variant="secondary" onClick={() => {
          const target = Object.values(g.movers).filter((m) => m.team === hitting && !m.out).sort((a, b) => Math.hypot(a.x - mine!.x, a.y - mine!.y) - Math.hypot(b.x - mine!.x, b.y - mine!.y))[0];
          if (target) throwAt([target.x, target.y]);
        }}>Throw at the nearest hitter</Button>}
        <p className="max-w-sm text-center text-sm text-ink-3">Move with arrow keys / WASD or the thumbstick. Stones go back biggest first. Holding the ball slows you down — throw it!</p>
      </div>
    </div>
  );
}
