import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { PRIZES, type Prize, type TambolaState, type Ticket } from '@recess/shared';
import { Button, Toggle } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

type View = Omit<TambolaState, 'bag'> & { remaining: number };

export default function TambolaBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const tickets: Ticket[] = g.tickets[me] ?? [];
  const called = new Set(g.called);
  const last = g.called.at(-1);
  const [dabbed, setDabbed] = useState<Set<number>>(new Set());
  const [autoDab, setAutoDab] = useState(false);
  const [speak, setSpeak] = useState(false);
  const spoken = useRef(g.called.length);
  useEffect(() => {
    if (g.called.length <= spoken.current) return;
    spoken.current = g.called.length;
    if (speak && last && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(last < 10 ? `Single number ${last}` : `${String(last).split('').join(' ')}, ${last}`);
      u.rate = 1.05;
      speechSynthesis.speak(u);
    }
  }, [g.called.length, last, speak]);
  const isDabbed = (n: number) => (autoDab ? called.has(n) : dabbed.has(n));
  const strikes = g.strikes[me] ?? 0;
  const blocked = strikes >= 3;
  const recentClaims = g.claims.slice(-4).reverse();

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => (g.strikes[id] ? <span className="text-xs text-bad" aria-label={`${g.strikes[id]} false claims`}>{'✗'.repeat(g.strikes[id]!)}</span> : null)} />
      <TurnBanner snap={{ ...snap, activePlayers: [] }} me={me} yourTurn="" waitingFor={g.finished ? 'All prizes claimed!' : `Calling numbers… ${g.remaining} left in the bag`} total={g.cfg.callSeconds} />
      <div className="grid gap-6 lg:grid-cols-[13rem_1fr]">
        <div className="flex flex-col items-center gap-3">
          <motion.div key={last} initial={{ scale: 0.4, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} className="grid size-36 place-items-center rounded-full border-4 border-ink bg-hi font-display text-6xl font-extrabold text-hi-ink shadow-ink" aria-live="assertive" aria-label={last ? `Number ${last}` : 'Waiting for the first number'}>
            {last ?? '–'}
          </motion.div>
          <p className="text-sm text-ink-2">Previous: {g.called.slice(-6, -1).reverse().join(', ') || '—'}</p>
          <div className="grid grid-cols-10 gap-0.5 text-[11px]" aria-label="Called numbers board">
            {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => (
              <span key={n} className={clsx('grid size-5 place-items-center rounded', called.has(n) ? 'bg-ink font-bold text-paper' : 'text-ink-3')}>
                {n}
              </span>
            ))}
          </div>
          <div className="w-full space-y-2">
            <Toggle checked={autoDab} onChange={setAutoDab} label="Auto-mark my ticket" />
            <Toggle checked={speak} onChange={setSpeak} label="Read numbers aloud" />
          </div>
        </div>
        <div className="space-y-5">
          {tickets.length === 0 && <p className="text-ink-2">You’re watching — tickets are private to each player.</p>}
          {tickets.map((t, ti) => (
            <div key={ti} className="space-y-3">
              <div className="overflow-x-auto">
                <table className="mx-auto border-collapse rounded-xl bg-paper-2 shadow-ink" aria-label={`Ticket ${ti + 1}`}>
                  <tbody>
                    {t.map((row, r) => (
                      <tr key={r}>
                        {row.map((n, c) => (
                          <td key={c} className="border-2 border-ink/70 p-0">
                            {n === null ? (
                              <span className="block size-10 bg-paper-3 sm:size-12" />
                            ) : (
                              <button
                                disabled={autoDab || !isPlayer}
                                onClick={() => setDabbed((d) => { const x = new Set(d); if (x.has(n)) x.delete(n); else x.add(n); return x; })}
                                aria-pressed={isDabbed(n)}
                                className={clsx('relative grid size-10 place-items-center font-display text-lg font-bold sm:size-12', isDabbed(n) && 'text-paper')}
                              >
                                {isDabbed(n) && <span className="absolute inset-1 rounded-full bg-c-red/90" aria-hidden />}
                                <span className="relative">{n}</span>
                              </button>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {isPlayer && !g.finished && (
                <div className="flex flex-wrap justify-center gap-2">
                  {(Object.keys(PRIZES) as Prize[]).map((p) => {
                    const won = g.winners[p];
                    return (
                      <Button key={p} size="sm" variant={won ? 'ghost' : 'secondary'} disabled={!!won || blocked || pending} onClick={() => void act({ type: 'claim', prize: p, ticket: ti })} title={won ? `Won by ${nameOf(g.names, won)}` : undefined}>
                        {won ? <s>{PRIZES[p].label}</s> : `${PRIZES[p].label} · ${PRIZES[p].points}`}
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          {blocked && <p className="text-center font-semibold text-bad">Three false claims — you can’t claim any more prizes this game.</p>}
          {!blocked && strikes > 0 && <p className="text-center text-sm text-bad">Careful: {strikes} false claim{strikes > 1 ? 's' : ''}. Three and you’re out of claims.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <ul className="space-y-1 rounded-2xl border-2 border-rule p-4" aria-label="Prizes">
              {(Object.keys(PRIZES) as Prize[]).map((p) => (
                <li key={p} className="flex justify-between gap-2">
                  <span>{PRIZES[p].label}</span>
                  <span className={clsx('font-semibold', g.winners[p] ? 'text-good' : 'text-ink-3')}>{g.winners[p] ? nameOf(g.names, g.winners[p]) : 'open'}</span>
                </li>
              ))}
            </ul>
            <ul className="space-y-1 text-sm" aria-live="polite" aria-label="Recent claims">
              {recentClaims.map((c, i) => (
                <li key={i} className={c.ok ? 'text-good' : 'text-bad'}>
                  {nameOf(g.names, c.player)} claimed {PRIZES[c.prize].label} — {c.ok ? 'valid!' : 'bogus!'}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
