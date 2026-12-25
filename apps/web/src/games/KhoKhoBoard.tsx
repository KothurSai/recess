import { Mark } from '@/components/Sticker';
import { useEffect } from 'react';
import { emblems } from '@/components/Gear';
import clsx from 'clsx';
import { KHO, SQUARES, type KhoKhoState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TEAM_LABEL, type BoardProps } from './common';
import { ArenaCaption, Joystick, fmtMs, nameOf, useArenaInput, useSmoothed } from './kit';

type View = KhoKhoState & { timeLeftMs: number | null };
const TEAM_FILL = ['var(--c-blue)', 'var(--c-orange)'];

export default function KhoKhoBoard({ game: g, snap, me, isPlayer, send, act }: BoardProps<View>) {
  const amChaser = g.chaser.controller === me;
  const myRunner = g.runners[me];
  const canMove = isPlayer && g.phase === 'play' && (amChaser || (!!myRunner && !myRunner.out));
  const joy = useArenaInput(send, canMove);
  const runnerTeam = (1 - g.chasing) as 0 | 1;
  const targets: Record<string, { x: number; y: number }> = { __chaser: g.chaser };
  for (const r of Object.values(g.runners)) if (!r.out) targets[r.id] = r;
  const pos = useSmoothed(targets, 120);
  const nearSquare = amChaser && SQUARES.some(([x, y]) => Math.hypot(x - g.chaser.x, y - g.chaser.y) < 46);

  useEffect(() => {
    if (!amChaser || g.phase !== 'play') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea')) return;
      if (e.code === 'KeyK' || e.code === 'Space') {
        e.preventDefault();
        void act({ type: 'kho' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [amChaser, g.phase, act]);

  const sitters = g.teams[g.chasing].filter((p) => p !== g.chaser.controller && !g.left.includes(p));
  const marks = emblems(snap, snap.players.map((p) => p.id));
  const cx = pos.__chaser ?? [g.chaser.x, g.chaser.y];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {([0, 1] as const).map((t) => (
          <div key={t} className={clsx('rounded-2xl border-2 p-2 sm:p-3', g.chasing === t ? 'border-ink' : 'border-rule')}>
            <p className="flex items-center justify-between gap-1 font-display text-base font-bold sm:mb-2 sm:text-lg">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 max-sm:text-sm"><span className="size-3 shrink-0 rounded-full" style={{ background: TEAM_FILL[t] }} />{TEAM_LABEL[t]} <span className="text-xs font-semibold text-ink-3">{g.chasing === t ? 'chasing' : 'running'}</span></span>
              <span className="shrink-0">{g.tags[t]}<span className="max-sm:sr-only"> tags</span></span>
            </p>
            <div className="hidden sm:block"><PlayerStrip snap={snap} me={me} ids={g.teams[t]} extra={(id) => (g.runners[id]?.out ? <span className="text-xs font-semibold text-bad">tagged</span> : id === g.chaser.controller ? <span className="text-xs font-semibold">chaser</span> : null)} /></div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3" aria-live="polite">
        <p className="font-display text-lg font-bold sm:text-xl">
          {amChaser ? <span className="hl">You’re the chaser — tag runners, call Kho next to a teammate to hand over</span> : myRunner && !myRunner.out ? <span className="hl">Run! Don’t get tagged</span> : myRunner?.out ? 'You were tagged — cheer on your team' : `${nameOf(g.names, g.chaser.controller)} is chasing`}
        </p>
        <span className="font-display text-xl font-bold">{fmtMs(g.timeLeftMs)}</span>
      </div>
      <div className="relative mx-auto max-w-[min(94vw,54rem)]">
        <svg viewBox={`0 0 ${KHO.w} ${KHO.h}`} className="w-full touch-none select-none rounded-2xl shadow-ink" role="img" aria-label="Kho kho court">
          <rect width={KHO.w} height={KHO.h} fill="#8fb86b" />
          <rect x="6" y="6" width={KHO.w - 12} height={KHO.h - 12} fill="none" stroke="#fff" strokeWidth="5" />
          <line x1={KHO.postL} y1={KHO.lane} x2={KHO.postR} y2={KHO.lane} stroke="#fff" strokeWidth="6" />
          {[KHO.postL, KHO.postR].map((x) => (
            <g key={x}>
              <rect x={x - 25} y="6" width="50" height={KHO.h - 12} fill="#fff" opacity="0.12" />
              <circle cx={x} cy={KHO.lane} r="12" fill="#7a4a24" stroke="#fff" strokeWidth="3" />
            </g>
          ))}
          {SQUARES.map(([x, y], i) => {
            const who = sitters[i % Math.max(1, sitters.length)];
            return (
              <g key={i}>
                <rect x={x - 18} y={y - 18} width="36" height="36" fill="#fff" opacity="0.35" />
                {who && i < Math.max(sitters.length, 8) && <circle cx={x} cy={y} r="13" fill={TEAM_FILL[g.chasing]} opacity="0.75" stroke="#1e2b5c" strokeWidth="2" />}
              </g>
            );
          })}
          {g.chaser.dirX !== 0 && g.phase === 'play' && <path d={`M${cx[0] + g.chaser.dirX * 30},${cx[1]} l${-g.chaser.dirX * 12},-9 v18 z`} fill="#1e2b5c" />}
          <g transform={`translate(${cx[0]} ${cx[1]})`}>
            <circle r={KHO.r + 7} fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="5 5" />
            <circle r={KHO.r} fill={TEAM_FILL[g.chasing]} stroke={amChaser ? '#ffe45c' : '#1e2b5c'} strokeWidth={amChaser ? 6 : 3} />
            {marks[g.chaser.controller] && <Mark e={marks[g.chaser.controller]!} s={32} />}
            <text y="40" textAnchor="middle" fontSize="18" fontWeight="700" fill="#1e2b5c">{nameOf(g.names, g.chaser.controller).slice(0, 8)}</text>
          </g>
          {Object.values(g.runners).filter((r) => !r.out).map((r) => {
            const [x, y] = pos[r.id] ?? [r.x, r.y];
            return (
              <g key={r.id} transform={`translate(${x} ${y})`}>
                <circle r={KHO.r} fill={TEAM_FILL[runnerTeam]} stroke={r.id === me ? '#ffe45c' : '#1e2b5c'} strokeWidth={r.id === me ? 6 : 3} />
                {marks[r.id] && <Mark e={marks[r.id]!} s={32} />}
                <text y="40" textAnchor="middle" fontSize="18" fontWeight="700" fill="#1e2b5c">{nameOf(g.names, r.id).slice(0, 8)}</text>
              </g>
            );
          })}
        </svg>
        {g.phase === 'ready' && <ArenaCaption>{g.message || 'Get ready'}</ArenaCaption>}
        {g.phase === 'result' && <ArenaCaption>{g.message}</ArenaCaption>}
        {g.phase === 'play' && g.message && (
          <p className="pointer-events-none absolute inset-x-0 top-2 text-center text-sm font-semibold text-[#1e2b5c]">{g.message}</p>
        )}
      </div>
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-6">
        <Joystick onMove={joy} disabled={!canMove} />
        {amChaser && (
          <Button size="lg" variant="highlight" disabled={g.phase !== 'play' || !nearSquare} onClick={() => void act({ type: 'kho' })}>
            Kho! (K)
          </Button>
        )}
        <p className="max-w-sm text-center text-sm text-ink-3">The chaser can’t cut across the middle line except round the posts, and can’t turn back mid-court. Hand over with Kho to change direction.</p>
      </div>
    </div>
  );
}
