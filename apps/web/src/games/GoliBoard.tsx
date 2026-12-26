import { Mark } from '@/components/Sticker';
import { memo, useMemo, useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
import { GOLI_TABLE, RING, type GoliState } from '@recess/shared';
import { PlayerStrip, SEAT_STROKE, TurnBanner, type BoardProps } from './common';
import { AimControls, nameOf, useSlingshot, type Aim } from './kit';
import { PullBack, useShotLayer, type Piece, type XY } from './shot';

const SHOOTER_R = 15;
const MARBLE_TINTS = ['#4f7cff', '#3fae7a', '#f2894a', '#8c6cf0', '#ef6461', '#f5c842'];
/** A glass marble: colour, a curl inside, a shine and a shaded edge. */
const marble = (fill: string, i: number) => (
  <svg key={fill} viewBox="-16 -16 32 32" className="block size-full">
    <circle r="15.2" fill={fill} stroke="#00000059" strokeWidth="1.5" />
    <path d="M-8 6 C-4 -9, 4 9, 9 -5" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3.4" strokeLinecap="round" transform={`rotate(${i * 47})`} />
    <circle cx="-5" cy="-6" r="3.4" fill="#fff" fillOpacity=".85" />
  </svg>
);
const MARBLES = MARBLE_TINTS.map(marble);
const Shooter = memo(function Shooter({ fill, mark }: { fill: string; mark?: string }) {
  return (
    <svg viewBox="-15 -15 30 30" className="block size-full overflow-visible">
      <circle r="13.5" fill={fill} stroke="#1e2b5c" strokeWidth="3" />
      {mark ? <Mark e={mark} s={34} /> : <circle cx="-4.5" cy="-5" r="3" fill="#fff" fillOpacity=".85" />}
    </svg>
  );
});

const onRing = (a: number): XY => [RING.x + Math.cos(a) * (RING.r + SHOOTER_R), RING.y + Math.sin(a) * (RING.r + SHOOTER_R)];
/** Walks the shooter round the ring's edge; straight there when it's shot from inside. */
function alongRing(from: XY, to: XY, k: number): XY {
  const onEdge = (p: XY) => Math.abs(Math.hypot(p[0] - RING.x, p[1] - RING.y) - RING.r - SHOOTER_R) < 10;
  if (!onEdge(from) || !onEdge(to)) return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
  const a = Math.atan2(from[1] - RING.y, from[0] - RING.x);
  const turn = Math.atan2(to[1] - RING.y, to[0] - RING.x) - a;
  return onRing(a + (((turn + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * k);
}

/** The ground and the chalk ring. Drawn once. */
const Ground = memo(function Ground() {
  return (
    <svg viewBox="0 0 1000 1000" className="absolute inset-0 size-full" aria-hidden>
      <rect width="1000" height="1000" fill="#c9a271" />
      <circle cx={RING.x} cy={RING.y} r={RING.r} fill="#d8b688" stroke="#6a4a2a" strokeWidth="6" strokeDasharray="14 10" />
    </svg>
  );
});

export default function GoliBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<GoliState>) {
  const current = g.players[g.turn]!;
  const myTurn = isPlayer && current === me && !g.finished;
  const [from, setFrom] = useState(Math.PI / 2); // bottom of the ring
  const [aim, setAim] = useState<Aim>({ angle: -Math.PI / 2, power: 0.5 });
  const [aiming, setAiming] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const start: [number, number] = g.shooterAt ?? onRing(from);
  const pieces: Piece[] = [
    ...g.marbles.map((m, i) => ({ id: m.id, r: m.r, at: m.out ? null : ([m.x, m.y] as XY), node: MARBLES[i % MARBLES.length] })),
    { id: 'shooter', r: SHOOTER_R, at: g.finished ? null : start },
  ];
  const roam = useMemo(() => (k: number) => onRing(Math.PI / 2 + (k - 0.5) * 4), []);
  const { layer, playing, aiming: theirs } = useShotLayer({
    shotKey: Object.values(g.shots).reduce((a, b) => a + b, 0),
    shot: g.last,
    friction: GOLI_TABLE.friction,
    pieces,
    cue: 'shooter',
    cueNode: (on) => {
      const who = on && g.last ? g.last.player : current;
      return <Shooter fill={SEAT_STROKE[g.players.indexOf(who) % 4]!} mark={gearOf(snap, who)?.emblem} />;
    },
    mine: isPlayer && g.last?.player === me,
    slide: alongRing,
    roam: !g.finished && !g.shooterAt && snap.players.find((p) => p.id === current)?.isBot ? roam : null,
  });
  const shoot = (a: Aim) => void act({ type: 'shoot', from, angle: a.angle, power: a.power });
  const sling = useSlingshot({ svg, origin: start, maxPull: 240, enabled: myTurn && !pending && !playing, onAim: (a) => { setAim(a); setAiming(true); }, onRelease: (a) => { setAiming(false); shoot(a); } });

  return (
    <div className="space-y-4">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.captured} extra={(id) => <span className="text-xs text-ink-3">{g.cfg.shotsEach - (g.shots[id] ?? 0)} shots</span>} />
      <TurnBanner snap={snap} me={me} yourTurn={g.shooterAt ? 'Keep going — shoot again from where you stopped' : 'Your shot — pick a spot on the ring, pull back, let go'} total={g.cfg.turnSeconds}>
        <span className="text-sm font-semibold text-ink-2">{g.marbles.filter((m) => !m.out).length} marbles left</span>
      </TurnBanner>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_16rem]">
        <div className="relative mx-auto aspect-square w-full max-w-[min(94vw,38rem)] touch-none select-none overflow-hidden rounded-[32px] shadow-ink" role="img" aria-label="Marble ring">
          <Ground />
          {layer}
          <svg ref={svg} viewBox="0 0 1000 1000" className="absolute inset-0 size-full" aria-hidden {...sling}>
            {theirs && <PullBack a={theirs} reach={420} pull={240} />}
            {myTurn && !playing && (
              <g pointerEvents="none">
                <line x1={start[0]} y1={start[1]} x2={start[0] + Math.cos(aim.angle) * (60 + aim.power * 420)} y2={start[1] + Math.sin(aim.angle) * (60 + aim.power * 420)} stroke="#1e2b5c" strokeWidth="4" strokeDasharray="10 10" opacity={aiming ? 0.9 : 0.45} />
                {aiming && <line x1={start[0]} y1={start[1]} x2={start[0] - Math.cos(aim.angle) * aim.power * 240} y2={start[1] - Math.sin(aim.angle) * aim.power * 240} stroke="#c9432f" strokeWidth="6" strokeLinecap="round" />}
              </g>
            )}
            <rect width="1000" height="1000" fill="transparent" />
          </svg>
        </div>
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
