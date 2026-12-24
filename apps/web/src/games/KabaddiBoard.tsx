import { Mark } from '@/components/Sticker';
import clsx from 'clsx';
import { emblems } from '@/components/Gear';
import { KABADDI, type KabaddiState } from '@recess/shared';
import { PlayerStrip, TEAM_LABEL, type BoardProps } from './common';
import { ArenaCaption, Joystick, fmtMs, nameOf, useArenaInput, useSmoothed } from './kit';

type View = KabaddiState & { breathLeftMs: number | null };
const TEAM_FILL = ['var(--c-blue)', 'var(--c-orange)'];

export default function KabaddiBoard({ game: g, snap, me, isPlayer, send }: BoardProps<View>) {
  const mine = g.players[me];
  const canMove = isPlayer && !!mine && !mine.out && g.phase === 'raid' && (g.raider === me || mine.team !== g.attacking);
  const joy = useArenaInput(send, canMove);
  const live = Object.fromEntries(Object.entries(g.players).filter(([id, p]) => !p.out && !g.left.includes(id)));
  const pos = useSmoothed(live);
  const myRole = !mine ? null : g.phase !== 'raid' ? null : g.raider === me ? 'raid' : mine.team === g.attacking ? 'wait' : mine.out ? 'out' : 'defend';
  const breath = g.breathLeftMs ?? 0;
  // Between raids, keep showing the team that just raided until the next raider steps up.
  const raidingTeam = g.raider ? g.players[g.raider]?.team ?? g.attacking : g.attacking;

  const marks = emblems(snap, snap.players.map((p) => p.id));
  const alone = Object.values(live).filter((p) => p.team !== raidingTeam).length === 1;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        {([0, 1] as const).map((t) => (
          <div key={t} className={clsx('rounded-2xl border-2 p-2 sm:p-3', raidingTeam === t ? 'border-ink' : 'border-rule')}>
            <p className="flex items-center justify-between gap-1 font-display text-base font-bold sm:mb-2 sm:text-lg">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 max-sm:text-sm"><span className="size-3 shrink-0 rounded-full" style={{ background: TEAM_FILL[t] }} />{TEAM_LABEL[t]}{raidingTeam === t && <span className="text-xs font-semibold text-ink-3">raiding</span>}</span>
              <span>{g.points[t]}</span>
            </p>
            <div className="hidden sm:block"><PlayerStrip snap={snap} me={me} ids={g.teams[t]} extra={(id) => (g.players[id]?.out ? <span className="text-xs font-semibold text-bad">out</span> : null)} /></div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3" aria-live="polite">
        <p className="font-display text-lg font-bold sm:text-xl">
          {myRole === 'raid' ? <span className="hl">You’re raiding! Cross the line, tag someone, get back before your breath runs out</span> : myRole === 'defend' ? <span className="hl">{alone ? 'Defend — grab the raider and stay on them until they drop' : 'Defend — surround the raider, two of you to tackle'}</span> : g.raider ? `${nameOf(g.names, g.raider)} is raiding` : ''}
        </p>
        <span className="text-sm font-semibold text-ink-2">Raid {Math.min(g.raidNo[0] + g.raidNo[1] + 1, g.cfg.raidsEach * 2)} of {g.cfg.raidsEach * 2}</span>
      </div>
      <div className="relative mx-auto max-w-[min(94vw,52rem)]">
        <svg viewBox={`0 0 ${KABADDI.w} ${KABADDI.h}`} className="w-full touch-none select-none rounded-2xl shadow-ink" role="img" aria-label="Kabaddi court">
          <rect width={KABADDI.w} height={KABADDI.h} fill="#c98f58" />
          <rect x="6" y="6" width={KABADDI.w - 12} height={KABADDI.h - 12} fill="none" stroke="#fff" strokeWidth="5" />
          <line x1={KABADDI.mid} y1="0" x2={KABADDI.mid} y2={KABADDI.h} stroke="#fff" strokeWidth="8" />
          <line x1={KABADDI.mid - 150} y1="0" x2={KABADDI.mid - 150} y2={KABADDI.h} stroke="#fff" strokeWidth="3" strokeDasharray="12 10" />
          <line x1={KABADDI.mid + 150} y1="0" x2={KABADDI.mid + 150} y2={KABADDI.h} stroke="#fff" strokeWidth="3" strokeDasharray="12 10" />
          <rect x={raidingTeam === 0 ? KABADDI.mid : 0} y="0" width={KABADDI.mid} height={KABADDI.h} fill="#000" opacity="0.06" />
          {Object.entries(live).map(([id, p]) => {
            const [x, y] = pos[id] ?? [p.x, p.y];
            const isRaider = id === g.raider;
            const touched = g.touched.includes(id);
            return (
              <g key={id} transform={`translate(${x} ${y})`}>
                {isRaider && <circle r={KABADDI.r + 10} fill="none" stroke="#fff" strokeWidth="4" strokeDasharray="6 6" />}
                <circle r={KABADDI.r} fill={TEAM_FILL[p.team]} stroke={id === me ? '#ffe45c' : '#1e2b5c'} strokeWidth={id === me ? 6 : 3} />
                {marks[id] && <Mark e={marks[id]!} s={34} />}
                {touched && <text y="-26" textAnchor="middle" fontSize="22">✋</text>}
                <text y="44" textAnchor="middle" fontSize="20" fontWeight="700" fill="#1e2b5c">{nameOf(g.names, id).slice(0, 8)}</text>
              </g>
            );
          })}
          {g.phase === 'raid' && g.raider && (
            <g>
              <rect x="20" y="18" width="200" height="16" rx="8" fill="#ffffff66" />
              <rect x="20" y="18" width={(200 * breath) / (g.cfg.breathSeconds * 1000)} height="16" rx="8" fill={breath < 5000 ? '#e04a4f' : '#1e2b5c'} />
              <text x="232" y="32" fontSize="20" fontWeight="700" fill="#1e2b5c">kabaddi-kabaddi… {fmtMs(breath)}</text>
            </g>
          )}
        </svg>
        {g.phase === 'ready' && <ArenaCaption>{g.raider ? `${nameOf(g.names, g.raider)} gets ready to raid` : 'Get ready'}</ArenaCaption>}
        {g.phase === 'result' && g.message && <ArenaCaption>{g.message}</ArenaCaption>}
      </div>
      <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center sm:gap-6">
        <Joystick onMove={joy} disabled={!canMove} />
        <p className="max-w-sm text-center text-sm text-ink-3">Arrow keys / WASD or the thumbstick. Raiders score a point per defender touched — if they make it back. Two defenders on the raider, or one holding on, is a tackle.</p>
      </div>
    </div>
  );
}
