import { Sticker } from '@/components/Sticker';
import { useEffect, useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
import { reducedMotion, spring } from '@/lib/motion';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import type { Ball, HandCricketState, Innings } from '@recess/shared';
import { Button } from '@/components/ui';
import { play } from '@/lib/sound';
import { TEAM_LABEL, TurnBanner, playerById, type BoardProps } from './common';

type View = Omit<HandCricketState, 'picks'> & {
  thrown: string[];
  ownPick: number | null;
  batter: string | null;
  bowler: string | null;
  target: number | null;
  ballsPerInnings: number | null;
  wicketsPerInnings: number | null;
};

const FINGERS = ['✊', '☝️', '✌️', '🤟', '🖖', '🖐️', '👍'];

const overs = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

export default function HandCricketBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const name = (id: string | null) => (id ? playerById(snap, id)?.displayName ?? g.names[id] ?? 'Player' : '');
  const teamName = (t: 0 | 1) => (g.teams[t].length === 1 ? name(g.teams[t][0]!) : TEAM_LABEL[t]);
  const inn = g.innings[g.innings.length - 1] as Innings | undefined;
  const mustThrow = isPlayer && snap.activePlayers.includes(me) && (g.phase === 'play' || g.phase === 'toss-throw');

  const lastRef = useRef<Ball | null>(null);
  useEffect(() => {
    if (g.lastBall && g.lastBall !== lastRef.current && JSON.stringify(g.lastBall) !== JSON.stringify(lastRef.current)) {
      if (lastRef.current !== null || g.innings.some((i) => i.log.length)) {
        const cue = g.lastBall.out ? 'lose' : g.lastBall.runs >= 4 ? 'win' : 'tap';
        setTimeout(() => play(cue), 520);
      }
      lastRef.current = g.lastBall;
    }
  }, [g.lastBall, g.innings]);

  return (
    <div className="space-y-6">
      {/* Scoreboard */}
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((t) => {
          const i = g.innings.find((x) => x.team === t);
          const batting = inn?.team === t && g.phase === 'play';
          return (
            <div key={t} className={clsx('rounded-2xl border-2 p-4', batting ? 'border-ink bg-paper-2' : 'border-rule')}>
              <div className="flex items-center justify-between gap-2">
                <p className="name font-display text-lg font-bold">{teamName(t as 0 | 1)}</p>
                {batting && <span className="rounded-full bg-hi px-2.5 py-0.5 text-xs font-bold text-hi-ink">Batting</span>}
              </div>
              {g.teams[t]!.length > 1 && <p className="name text-sm text-ink-3">{g.teams[t]!.map(name).join(', ')}</p>}
              <p className="mt-1 font-hand text-5xl font-bold leading-none">
                {i ? (
                  <>
                    {i.runs}/{i.wickets}
                    <span className="ml-2 text-2xl text-ink-3">({overs(i.balls)} ov)</span>
                  </>
                ) : (
                  <span className="text-ink-3">yet to bat</span>
                )}
              </p>
            </div>
          );
        })}
      </div>

      {g.target !== null && inn && g.phase === 'play' && (
        <p className="text-center text-lg">
          {teamName(inn.team)} need <strong className="hl font-bold">{Math.max(0, g.target - inn.runs)}</strong> run{g.target - inn.runs === 1 ? '' : 's'}
          {g.ballsPerInnings ? ` from ${g.ballsPerInnings - inn.balls} ball${g.ballsPerInnings - inn.balls === 1 ? '' : 's'}` : ''}
        </p>
      )}

      {/* Phase-specific play area */}
      {g.phase === 'toss-call' && (
        <div className="space-y-4 text-center">
          <TurnBanner snap={snap} me={me} yourTurn="Call the toss: odd or even?" waitingFor={`${name(g.toss.caller)} is calling the toss…`} total={g.cfg.pickSeconds} />
          {isPlayer && g.toss.caller === me && (
            <div className="flex justify-center gap-3">
              <Button size="lg" variant="highlight" disabled={pending} onClick={() => void act({ type: 'call', call: 'odd' })}>Odd</Button>
              <Button size="lg" variant="highlight" disabled={pending} onClick={() => void act({ type: 'call', call: 'even' })}>Even</Button>
            </div>
          )}
        </div>
      )}

      {g.phase === 'toss-throw' && (
        <div className="space-y-4">
          <TurnBanner
            snap={snap}
            me={me}
            yourTurn={`Throw for the toss — ${name(g.toss.caller)} called ${g.toss.call}`}
            waitingFor={`Captains are throwing… ${name(g.toss.caller)} called ${g.toss.call}`}
            total={g.cfg.pickSeconds}
          />
          {mustThrow && <Throws onThrow={(n) => void act({ type: 'throw', n })} disabled={pending} />}
          {isPlayer && !mustThrow && g.toss.throws[me] !== undefined && <p className="text-center text-ink-2">You threw {g.toss.throws[me]}. Waiting for the other captain.</p>}
        </div>
      )}

      {g.phase === 'toss-choice' && (
        <div className="space-y-4 text-center">
          <p className="text-lg">
            Throws added up to <strong>{g.toss.sum}</strong> ({(g.toss.sum ?? 0) % 2 === 0 ? 'even' : 'odd'}). <strong>{name(g.toss.winner)}</strong> won the toss.
          </p>
          <TurnBanner snap={snap} me={me} yourTurn="You won the toss! Bat or bowl?" waitingFor={`${name(g.toss.winner)} is choosing…`} total={g.cfg.pickSeconds} />
          {isPlayer && g.toss.winner === me && (
            <div className="flex justify-center gap-3">
              <Button size="lg" variant="highlight" disabled={pending} onClick={() => void act({ type: 'choose', choice: 'bat' })}>🏏 Bat first</Button>
              <Button size="lg" variant="secondary" disabled={pending} onClick={() => void act({ type: 'choose', choice: 'bowl' })}>🥎 Bowl first</Button>
            </div>
          )}
        </div>
      )}

      {g.phase === 'play' && inn && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-center">
            <span>
              <span className="text-ink-3">On strike </span>
              <strong>{name(g.batter)}</strong>
            </span>
            <span>
              <span className="text-ink-3">Bowling </span>
              <strong>{name(g.bowler)}</strong>
            </span>
          </div>
          <TurnBanner
            snap={snap}
            me={me}
            yourTurn={g.batter === me ? 'You’re batting — pick your shot' : 'You’re bowling — try to match them'}
            total={g.cfg.pickSeconds}
          />
          <LastBall gear={(id) => gearOf(snap, id)?.emblem} ball={g.lastBall} name={name} no={g.innings.reduce((a, i) => a + i.balls, 0)} />
          {mustThrow ? (
            <Throws onThrow={(n) => void act({ type: 'throw', n })} disabled={pending} />
          ) : (
            isPlayer &&
            g.ownPick !== null && <p className="text-center text-ink-2">You threw {g.ownPick}. Waiting for the reveal…</p>
          )}
          <BallLog inn={inn} />
        </div>
      )}

      {/* The ball that decided it. */}
      {g.phase === 'done' && inn && (
        <div className="space-y-5">
          <LastBall gear={(id) => gearOf(snap, id)?.emblem} ball={g.lastBall} name={name} no={g.innings.reduce((a, i) => a + i.balls, 0)} />
          <BallLog inn={inn} />
        </div>
      )}

      {g.phase === 'break' && (
        <div className="space-y-2 text-center">
          <LastBall gear={(id) => gearOf(snap, id)?.emblem} ball={g.lastBall} name={name} no={g.innings.reduce((a, i) => a + i.balls, 0)} />
          <p className="font-display text-2xl font-bold">Innings break</p>
          <p className="text-lg text-ink-2">
            {teamName(((1 - (g.innings[0]?.team ?? 0)) as 0 | 1))} need <strong>{(g.innings[0]?.runs ?? 0) + 1}</strong> to win.
          </p>
        </div>
      )}
    </div>
  );
}

function Throws({ onThrow, disabled }: { onThrow(n: number): void; disabled: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (disabled || (e.target as HTMLElement).tagName === 'INPUT') return;
      const n = Number(e.key);
      if (e.key.length === 1 && n >= 0 && n <= 6) onThrow(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onThrow, disabled]);
  return (
    <div className="grid grid-cols-7 gap-1.5 sm:gap-3" role="group" aria-label="Throw a number">
      {FINGERS.map((f, n) => (
        <button
          key={n}
          disabled={disabled}
          onClick={() => onThrow(n)}
          className="flex flex-col items-center gap-1 rounded-2xl border-2 border-rule bg-paper-2 py-3 shadow-ink transition hover:-translate-y-0.5 hover:border-ink active:translate-y-0 disabled:opacity-50"
          aria-label={`Throw ${n}`}
        >
          <span className="text-2xl sm:text-3xl" aria-hidden>{f}</span>
          <span className="font-hand text-3xl font-bold leading-none">{n}</span>
        </button>
      ))}
    </div>
  );
}

function LastBall({ ball, name, no, gear }: { ball: Ball | null; name(id: string): string; no: number; gear?(id: string): string | undefined }) {
  return (
    <div className="flex min-h-24 items-center justify-center">
      <AnimatePresence mode="popLayout">
        {ball && (
          <motion.div key={no} exit={{ opacity: 0, transition: { duration: 0.12 } }} className="flex items-center gap-4 sm:gap-6">
            <Hand label={name(ball.batter)} n={ball.bat} emblem={gear?.(ball.batter)} />
            <motion.span initial={{ scale: 0.4, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ ...spring.heavy, delay: 0.55 }} className={clsx('font-display text-3xl font-extrabold sm:text-4xl', ball.out ? 'text-bad' : ball.runs >= 4 ? 'hl' : '')}>
              {ball.out ? 'OUT!' : ball.runs === 6 ? 'SIX!' : ball.runs === 4 ? 'FOUR!' : ball.runs === 0 ? 'Dot' : `+${ball.runs}`}
            </motion.span>
            <Hand label={name(ball.bowler)} n={ball.bowl} emblem={gear?.(ball.bowler)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Hand({ n, label, emblem }: { n: number; label: string; emblem?: string }) {
  // Fist first, then the number: both hands open together.
  const [open, setOpen] = useState(reducedMotion());
  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 480);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="flex flex-col items-center">
      <span className="relative text-4xl" aria-hidden>
        {open ? FINGERS[n] : <span className="pump" style={{ animationIterationCount: 2 }}>✊</span>}
        {emblem && <Sticker e={emblem} size={44} className="absolute -bottom-2 -right-7" />}
      </span>
      <span className={clsx('font-hand text-3xl font-bold leading-none transition-opacity', !open && 'opacity-0')}>{n}</span>
      <span className="name max-w-28 text-center text-xs text-ink-3">{label}</span>
    </div>
  );
}

function BallLog({ inn }: { inn: Innings }) {
  const recent = inn.log.slice(-12);
  if (!recent.length) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Recent balls">
      {recent.map((b, i) => (
        <span
          key={inn.log.length - recent.length + i}
          className={clsx('grid size-9 place-items-center rounded-full border-2 font-hand text-xl font-bold', b.out ? 'border-bad bg-bad/10 text-bad' : b.runs >= 4 ? 'border-transparent bg-hi text-hi-ink' : 'border-rule')}
        >
          {b.out ? 'W' : b.runs}
        </span>
      ))}
    </div>
  );
}
