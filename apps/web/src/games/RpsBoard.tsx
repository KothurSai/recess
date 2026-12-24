import { useEffect, useRef, useState, type ReactNode } from 'react';
import { reducedMotion, spring } from '@/lib/motion';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import type { Hand, RpsMatch, RpsState } from '@recess/shared';
import { Countdown } from '@/components/ui';
import { play } from '@/lib/sound';
import { Emblem, gearOf } from '@/components/Gear';
import { playerById, type BoardProps } from './common';

type MatchView = Omit<RpsMatch, 'picks'> & { thrown: string[]; ownPick: Hand | null };
type View = Omit<RpsState, 'rounds'> & { rounds: MatchView[][] };

const EMOJI: Record<Hand, string> = { rock: '✊', paper: '✋', scissors: '✌️' };

export default function RpsBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const name = (id: string | null) => (id ? playerById(snap, id)?.displayName ?? g.names[id] ?? 'Player' : 'Bye');
  const round = g.rounds[g.rounds.length - 1]!;
  const mine = round.find((m) => m.a === me || m.b === me);
  const need = Math.ceil(g.cfg.bestOf / 2);
  const out = g.eliminated.includes(me);
  const lastThrows = useRef(0);
  useEffect(() => {
    const n = mine?.throws.length ?? 0;
    if (n > lastThrows.current && mine) {
      const t = mine.throws[n - 1]!;
      const iWon = (t.winner === 'a' && mine.a === me) || (t.winner === 'b' && mine.b === me);
      setTimeout(() => play(t.winner === null ? 'tap' : iWon ? 'win' : 'lose'), 800);
    }
    lastThrows.current = n;
  }, [mine, me]);

  return (
    <div className="space-y-8">
      {g.rounds.length > 1 || round.length > 1 ? (
        <p className="text-center font-display text-xl font-bold">
          {round.length === 1 ? 'Final' : round.length === 2 ? 'Semi-finals' : `Round ${g.rounds.length}`} · best of {g.cfg.bestOf}
        </p>
      ) : (
        <p className="text-center text-ink-2">First to {need} wins</p>
      )}

      {mine && isPlayer ? (
        <MatchCard gear={(id) => <Emblem look={gearOf(snap, id)} />} m={mine} me={me} name={name} need={need} act={act} pending={pending} deadline={mine.deadline} total={g.cfg.pickSeconds} />
      ) : (
        <p className="text-center text-lg text-ink-2">{out ? 'You’re out of the tournament — cheer on the others!' : 'Watching the matches…'}</p>
      )}

      {(round.length > 1 || g.rounds.length > 1) && (
        <section aria-label="Bracket">
          <h3 className="mb-3 font-display text-lg font-bold">Bracket</h3>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {g.rounds.map((r, ri) => (
              <ol key={ri} className="flex min-w-48 flex-col justify-around gap-3">
                {r.map((m) => (
                  <li key={m.id} className={clsx('rounded-xl border-2 bg-paper-2 p-2 text-sm', m === mine && !m.winner ? 'border-ink' : 'border-rule')}>
                    {[m.a, m.b].map((p, k) => (
                      <div key={k} className={clsx('flex justify-between gap-2', m.winner && m.winner !== p && 'text-ink-3 line-through')}>
                        <span className="truncate">{name(p)}</span>
                        {p && <span className="font-hand text-lg font-bold">{k === 0 ? m.winsA : m.winsB}</span>}
                      </div>
                    ))}
                  </li>
                ))}
              </ol>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Both fists pump three times, then open at once. */
function Reveal({ hand, label, flip }: { hand: Hand; label: string; flip?: boolean }) {
  const [open, setOpen] = useState(reducedMotion());
  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 780);
    return () => clearTimeout(t);
  }, []);
  return (
    <span className={clsx('inline-block text-6xl', flip && '-scale-x-100')} role="img" aria-label={label}>
      {open ? <motion.span className="inline-block" initial={{ scale: 1.35 }} animate={{ scale: 1 }} transition={spring.snap}>{EMOJI[hand]}</motion.span> : <span className="pump">{EMOJI.rock}</span>}
    </span>
  );
}

function MatchCard({ gear, m, me, name, need, act, pending, deadline, total }: { m: MatchView; me: string; name(id: string | null): string; need: number; act(a: unknown): Promise<boolean>; pending: boolean; deadline: number | null; total: number; gear(id: string): ReactNode }) {
  const iAmA = m.a === me;
  const opp = iAmA ? m.b : m.a;
  const myWins = iAmA ? m.winsA : m.winsB;
  const oppWins = iAmA ? m.winsB : m.winsA;
  const last = m.throws[m.throws.length - 1];
  const canThrow = !m.winner && !m.ownPick && m.b !== null;
  const oppThrew = opp ? m.thrown.includes(opp) : false;
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center justify-center gap-6 text-center">
        <div>
          <p className="flex items-center justify-center gap-1.5 font-semibold">You {gear(me)}</p>
          <p className="font-hand text-6xl font-bold leading-none">{myWins}</p>
        </div>
        <span className="font-display text-2xl text-ink-3">vs</span>
        <div>
          <p className="flex max-w-36 items-center justify-center gap-1.5 font-semibold"><span className="truncate">{name(opp)}</span> {opp && gear(opp)}</p>
          <p className="font-hand text-6xl font-bold leading-none">{oppWins}</p>
        </div>
      </div>
      <div className="flex justify-center gap-1" aria-label={`First to ${need}`}>
        {Array.from({ length: need }, (_, i) => (
          <span key={i} className={clsx('h-1.5 w-8 rounded-full', i < myWins ? 'bg-good' : 'bg-rule')} />
        ))}
      </div>

      {last && (
        <div key={m.throws.length} className="flex items-center justify-center gap-6">
          <Reveal hand={iAmA ? last.a : last.b} label={`You threw ${iAmA ? last.a : last.b}`} />
          <motion.span initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring.snap, delay: 0.85 }} className="min-w-24 text-center font-display text-2xl font-bold">
            {last.winner === null ? 'Draw' : (last.winner === 'a') === iAmA ? <span className="hl">You win</span> : 'They win'}
          </motion.span>
          <Reveal hand={iAmA ? last.b : last.a} label={`They threw ${iAmA ? last.b : last.a}`} flip />
        </div>
      )}

      {m.winner ? (
        <p className="text-center font-display text-2xl font-bold">{m.winner === me ? 'You take the match!' : `${name(m.winner)} takes the match`}</p>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <p className="font-display text-xl font-bold">{canThrow ? <span className="hl">Throw your hand</span> : `Locked in ${EMOJI[m.ownPick!]} — waiting…`}</p>
            <Countdown deadline={deadline} total={total} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            {(['rock', 'paper', 'scissors'] as Hand[]).map((h) => (
              <button
                key={h}
                disabled={!canThrow || pending}
                onClick={() => void act({ type: 'throw', hand: h })}
                className={clsx(
                  'flex flex-col items-center gap-2 rounded-3xl border-2 bg-paper-2 py-5 shadow-ink transition hover:-translate-y-1 disabled:hover:translate-y-0',
                  m.ownPick === h ? 'border-transparent bg-hi text-hi-ink' : 'border-rule',
                  !canThrow && m.ownPick !== h && 'opacity-40',
                )}
              >
                <span className="text-5xl" aria-hidden>{EMOJI[h]}</span>
                <span className="font-semibold capitalize">{h}</span>
              </button>
            ))}
          </div>
          <p className="text-center text-sm text-ink-3">{oppThrew ? `${name(opp)} has thrown.` : `${name(opp)} is deciding…`}</p>
        </>
      )}
    </div>
  );
}
