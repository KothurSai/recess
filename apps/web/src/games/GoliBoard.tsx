import { Mark } from '@/components/Sticker';
import { useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
import { RING, type GoliState } from '@recess/shared';
import { PlayerStrip, SEAT_STROKE, TurnBanner, type BoardProps } from './common';
import { AimControls, nameOf, useReplay, useSlingshot, type Aim } from './kit';

const SHOOTER_R = 15;
const MARBLE_TINTS = ['#4f7cff', '#3fae7a', '#f2894a', '#8c6cf0', '#ef6461', '#f5c842'];

export default function GoliBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<GoliState>) {
  const current = g.players[g.turn]!;
  const myTurn = isPlayer && current === me && !g.finished;
  const [from, setFrom] = useState(Math.PI / 2); // bottom of the ring
  const [aim, setAim] = useState<Aim>({ angle: -Math.PI / 2, power: 0.5 });
  const [aiming, setAiming] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const replay = useReplay(g.last);
  const playing = replay !== null;
  const start: [number, number] = g.shooterAt ?? [RING.x + Math.cos(from) * (RING.r + SHOOTER_R), RING.y + Math.sin(from) * (RING.r + SHOOTER_R)];
  const shoot = (a: Aim) => void act({ type: 'shoot', from, angle: a.angle, power: a.power });
  const sling = useSlingshot({ svg, origin: start, maxPull: 240, enabled: myTurn && !pending && !playing, onAim: (a) => { setAim(a); setAiming(true); }, onRelease: (a) => { setAiming(false); shoot(a); } });
  const seat = g.players.indexOf(current);
  const shooterMark = gearOf(snap, playing && g.last ? g.last.player : current)?.emblem;
  const shooterPos = replay?.get('shooter') ?? (playing ? null : start);

  return (
    <div className="space-y-4">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.captured} extra={(id) => <span className="text-xs text-ink-3">{g.cfg.shotsEach - (g.shots[id] ?? 0)} shots</span>} />
      <TurnBanner snap={snap} me={me} yourTurn={g.shooterAt ? 'Keep going — shoot again from where you stopped' : 'Your shot — pick a spot on the ring, pull back, let go'} total={g.cfg.turnSeconds}>
        <span className="text-sm font-semibold text-ink-2">{g.marbles.filter((m) => !m.out).length} marbles left</span>
      </TurnBanner>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_16rem]">
        <svg ref={svg} viewBox="0 0 1000 1000" className="mx-auto w-full max-w-[min(94vw,38rem)] touch-none select-none rounded-[32px] shadow-ink" role="img" aria-label="Marble ring" {...sling}>
          <defs>
            <radialGradient id="ground" cx="50%" cy="45%" r="70%">
              <stop offset="0%" stopColor="#d9b98a" />
              <stop offset="100%" stopColor="#b88d5c" />
            </radialGradient>
            <radialGradient id="glass" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
              <stop offset="40%" stopColor="#ffffff" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.25" />
            </radialGradient>
          </defs>
          <rect width="1000" height="1000" fill="url(#ground)" />
          <circle cx={RING.x} cy={RING.y} r={RING.r} fill="none" stroke="#6a4a2a" strokeWidth="6" strokeDasharray="14 10" />
          {g.marbles.map((m, i) => {
            const p = replay?.get(m.id) ?? [m.x, m.y];
            if (m.out && !replay?.has(m.id)) return null;
            return (
              <g key={m.id}>
                <circle cx={p[0]} cy={p[1]} r={m.r} fill={MARBLE_TINTS[i % MARBLE_TINTS.length]} />
                <circle cx={p[0]} cy={p[1]} r={m.r} fill="url(#glass)" />
              </g>
            );
          })}
          {shooterPos && (
            <g>
              <circle cx={shooterPos[0]} cy={shooterPos[1]} r={SHOOTER_R} fill={SEAT_STROKE[seat % 4]} stroke="#1e2b5c" strokeWidth="3" />
              <circle cx={shooterPos[0]} cy={shooterPos[1]} r={SHOOTER_R} fill="url(#glass)" />
              {shooterMark && <Mark e={shooterMark} x={shooterPos[0]!} y={shooterPos[1]!} s={34} />}
            </g>
          )}
          {myTurn && !playing && (
            <g pointerEvents="none">
              <line x1={start[0]} y1={start[1]} x2={start[0] + Math.cos(aim.angle) * (60 + aim.power * 420)} y2={start[1] + Math.sin(aim.angle) * (60 + aim.power * 420)} stroke="#1e2b5c" strokeWidth="4" strokeDasharray="10 10" opacity={aiming ? 0.9 : 0.45} />
              {aiming && <line x1={start[0]} y1={start[1]} x2={start[0] - Math.cos(aim.angle) * aim.power * 240} y2={start[1] - Math.sin(aim.angle) * aim.power * 240} stroke="#c9432f" strokeWidth="6" strokeLinecap="round" />}
            </g>
          )}
        </svg>
        <aside className="space-y-4">
          {myTurn && !playing && (
            <AimControls
              aim={aim}
              setAim={setAim}
              onShoot={() => shoot(aim)}
              disabled={pending}
              extra={
                !g.shooterAt && (
                  <label className="flex flex-col text-sm font-semibold text-ink-2">
                    Start spot on the ring
                    <input
                      type="range"
                      min={0}
                      max={359}
                      value={Math.round(((from * 180) / Math.PI + 360) % 360)}
                      onChange={(e) => {
                        const f = (Number(e.target.value) * Math.PI) / 180;
                        setFrom(f);
                        setAim((a) => ({ ...a, angle: f + Math.PI })); // face the middle
                      }}
                      className="w-40"
                    />
                  </label>
                )
              }
            />
          )}
          {g.last && !playing && (
            <p className="text-center text-sm text-ink-2" aria-live="polite">
              {nameOf(g.names, g.last.player)} {g.last.captured.length ? `knocked out ${g.last.captured.length}!` : 'missed.'} {g.last.continues && 'Shoots again from inside the ring.'}
            </p>
          )}
          <p className="text-sm text-ink-3">Knock marbles out of the ring to keep them. If your shooter stops inside the ring after a hit, you shoot again from there. Most marbles wins.</p>
        </aside>
      </div>
    </div>
  );
}
