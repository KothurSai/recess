import { useEffect, useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
import clsx from 'clsx';
import { BASELINES, CARROM_TABLE, strikerSpot, type CarromState } from '@recess/shared';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { AimControls, nameOf, useReplay, useSlingshot, type Aim } from './kit';

const ROT = [0, 180, -90, 90]; // rotate so your own baseline is at the bottom
/** Offset of the second (outer) baseline rule, away from the centre. */
const ox = (x0: number, y0: number, y1: number) => (y0 === y1 ? 0 : x0 < 500 ? -26 : 26);
const oy = (x0: number, x1: number, y0: number) => (x0 === x1 ? 0 : y0 < 500 ? -26 : 26);
const COIN_FILL: Record<string, string> = { W: '#f4ead2', B: '#2b2b2b', Q: '#d9443e', S: '#7fb8e8' };

export default function CarromBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<CarromState>) {
  const mySeat = g.seats.findIndex((s) => s.player === me);
  const view = mySeat >= 0 ? mySeat : 0;
  const rot = ROT[view]!;
  const rotRad = (rot * Math.PI) / 180;
  // In these views the baseline runs right-to-left on screen.
  const flip = view === 1 || view === 3;
  const turnSeat = g.seats[g.turn]!;
  const myTurn = isPlayer && turnSeat.player === me && !g.winner && !g.abandoned;
  const [pos, setPos] = useState(0.5);
  const [aim, setAim] = useState<Aim>({ angle: -Math.PI / 2 - rotRad, power: 0.5 });
  const [aiming, setAiming] = useState(false);
  const group = useRef<SVGGElement>(null);
  const replay = useReplay(g.last);
  const playing = replay !== null;
  useEffect(() => {
    if (myTurn) setAim((a) => ({ ...a, angle: -Math.PI / 2 - rotRad }));
  }, [myTurn, g.shotNo, rotRad]);

  const striker = strikerSpot(g.turn, myTurn ? pos : 0.5);
  const shoot = (a: Aim) => void act({ type: 'strike', pos, angle: a.angle, power: a.power });
  const sling = useSlingshot({ svg: group, origin: striker, maxPull: 260, enabled: myTurn && !pending && !playing, onAim: (a) => { setAim(a); setAiming(true); }, onRelease: (a) => { setAiming(false); shoot(a); } });

  // Keyboard: ← → slide the striker along the baseline.
  useEffect(() => {
    if (!myTurn) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        setPos((p) => Math.min(1, Math.max(0, p + (e.key === 'ArrowRight' ? 0.03 : -0.03) * (flip ? -1 : 1))));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [myTurn, flip]);

  const strikerMark = gearOf(snap, (playing && g.last ? g.seats[g.last.seat] : turnSeat)?.player)?.emblem;
  const coins = g.discs.filter((d) => !d.out || replay?.has(d.id));
  const colourName = (c: string) => (c === 'white' ? 'White' : 'Black');
  const [[bx0, by0], [bx1, by1]] = BASELINES[g.turn]!;

  return (
    <div className="space-y-4">
      <PlayerStrip
        snap={snap}
        me={me}
        ids={g.seats.map((s) => s.player)}
        colors={Object.fromEntries(g.seats.map((s) => [s.player, s.colour === 'white' ? 'bg-[#f4ead2] ring-1 ring-ink/40' : 'bg-[#2b2b2b]']))}
        scores={Object.fromEntries(g.seats.map((s) => [s.player, `${g.pocketed[s.colour]}/9`]))}
      />
      <TurnBanner snap={snap} me={me} yourTurn="Your strike — drag back from the striker and let go" total={g.cfg.turnSeconds}>
        {g.queenCoveredBy ? <span className="text-sm">Queen: {colourName(g.queenCoveredBy)}</span> : g.queenPending !== null ? <span className="text-sm font-semibold text-c-red">Cover the queen!</span> : null}
      </TurnBanner>
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_16rem]">
        <svg viewBox="0 0 1000 1000" className="mx-auto w-full max-w-[min(94vw,40rem)] touch-none select-none rounded-[28px] shadow-ink" role="img" aria-label="Carrom board">
          <g ref={group} transform={`rotate(${rot} 500 500)`} {...sling}>
            <rect width="1000" height="1000" rx="28" fill="#7a4a24" />
            <rect x="34" y="34" width="932" height="932" fill="#f1d9a7" />
            {CARROM_TABLE.pockets.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#1d1d1d" />)}
            {BASELINES.map(([[x0, y0], [x1, y1]], i) => (
              <g key={i} stroke="#6b3d1f" strokeWidth="3" fill="none">
                <line x1={x0} y1={y0} x2={x1} y2={y1} />
                <line x1={x0 + ox(x0, y0, y1)} y1={y0 + oy(x0, x1, y0)} x2={x1 + ox(x0, y0, y1)} y2={y1 + oy(x0, x1, y0)} />
                <circle cx={x0} cy={y0} r="13" fill="#c9432f" stroke="none" />
                <circle cx={x1} cy={y1} r="13" fill="#c9432f" stroke="none" />
              </g>
            ))}
            {[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy], i) => (
              <line key={i} x1={500 + sx! * 140} y1={500 + sy! * 140} x2={500 + sx! * 380} y2={500 + sy! * 380} stroke="#6b3d1f" strokeWidth="3" />
            ))}
            <circle cx="500" cy="500" r="110" fill="none" stroke="#6b3d1f" strokeWidth="3" />
            <circle cx="500" cy="500" r="22" fill="none" stroke="#c9432f" strokeWidth="3" />
            {/* Active baseline */}
            <line x1={bx0} y1={by0} x2={bx1} y2={by1} stroke="var(--hi)" strokeWidth="9" strokeOpacity={0.6} strokeLinecap="round" />
            {coins.map((d) => {
              const p = replay?.get(d.id) ?? [d.x, d.y];
              return (
                <g key={d.id} opacity={d.out && !replay ? 0 : 1}>
                  <circle cx={p[0]} cy={p[1]} r={d.r} fill={COIN_FILL[d.id[0]!]} stroke="#00000055" strokeWidth="2" />
                  <circle cx={p[0]} cy={p[1]} r={d.r * 0.55} fill="none" stroke={d.id[0] === 'B' ? '#ffffff33' : '#00000022'} strokeWidth="2" />
                </g>
              );
            })}
            {(replay?.get('S') || !playing) && (
              <circle cx={replay?.get('S')?.[0] ?? striker[0]} cy={replay?.get('S')?.[1] ?? striker[1]} r={24} fill={COIN_FILL.S} stroke="#1e2b5c" strokeWidth="3" className={clsx(myTurn && !playing && 'cursor-grab')} />
            )}
            {strikerMark && (replay?.get('S') || !playing) && (
              <text transform={`translate(${replay?.get('S')?.[0] ?? striker[0]} ${replay?.get('S')?.[1] ?? striker[1]}) rotate(${-rot})`} y={11} textAnchor="middle" fontSize={32} pointerEvents="none">{strikerMark}</text>
            )}
            {myTurn && !playing && (
              <g pointerEvents="none">
                <line x1={striker[0]} y1={striker[1]} x2={striker[0] + Math.cos(aim.angle) * (90 + aim.power * 380)} y2={striker[1] + Math.sin(aim.angle) * (90 + aim.power * 380)} stroke="#1e2b5c" strokeWidth="4" strokeDasharray="10 10" opacity={aiming ? 0.9 : 0.45} />
                {aiming && <line x1={striker[0]} y1={striker[1]} x2={striker[0] - Math.cos(aim.angle) * aim.power * 260} y2={striker[1] - Math.sin(aim.angle) * aim.power * 260} stroke="#c9432f" strokeWidth="6" strokeLinecap="round" />}
              </g>
            )}
            <rect width="1000" height="1000" fill="transparent" />
          </g>
        </svg>
        <aside className="space-y-4">
          {myTurn && !playing && (
            <AimControls
              aim={{ angle: aim.angle + rotRad, power: aim.power }}
              setAim={(a) => setAim({ angle: a.angle - rotRad, power: a.power })}
              onShoot={() => shoot(aim)}
              disabled={pending}
              extra={
                <label className="flex flex-col text-sm font-semibold text-ink-2">
                  Striker position
                  <input type="range" min={0} max={100} value={Math.round((flip ? 1 - pos : pos) * 100)} onChange={(e) => setPos(flip ? 1 - Number(e.target.value) / 100 : Number(e.target.value) / 100)} className="w-40" />
                </label>
              }
            />
          )}
          {g.last && !playing && (
            <p className="text-center text-sm text-ink-2" aria-live="polite">
              {nameOf(g.names, g.seats[g.last.seat]?.player)}: {g.last.pocketed.filter((id) => id !== 'S').length ? `pocketed ${g.last.pocketed.filter((id) => id !== 'S').length}` : 'no coins'}
              {g.last.foul && <b className="text-bad"> · Foul: {g.last.foul}</b>}
              {g.last.continues && ' · plays again'}
            </p>
          )}
          <ul className="space-y-1 text-sm text-ink-2">
            {g.seats.map((s) => (
              <li key={s.player}>
                {nameOf(g.names, s.player)} plays <b>{colourName(s.colour)}</b>
              </li>
            ))}
          </ul>
          <p className="text-sm text-ink-3">Pocket all your coins to win. Pocket the queen, then cover it with one of yours on the next shot. Pocketing the striker is a foul and returns a coin.</p>
        </aside>
      </div>
    </div>
  );
}
