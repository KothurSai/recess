import { Sticker } from '@/components/Sticker';
import { say, soundOn } from '@/lib/sound';
import { useUi } from '@/stores/ui';
import { useEffect, useRef, useState } from 'react';
import { gearOf } from '@/components/Gear';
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
  const [speak, setSpeak] = useState(() => soundOn() && useUi.getState().voice);
  const spoken = useRef(g.called.length);
  useEffect(() => {
    if (g.called.length <= spoken.current) return;
    spoken.current = g.called.length;
    if (speak && last) say(`housie/${last}`, { force: true });
  }, [g.called.length, last, speak]);
  // Only called numbers can be marked.
  const isDabbed = (n: number) => called.has(n) && (autoDab || dabbed.has(n));
  const [early, setEarly] = useState<{ n: number; k: number } | null>(null);
  useEffect(() => {
    if (!early) return;
    const t = setTimeout(() => setEarly(null), 2200);
    return () => clearTimeout(t);
  }, [early]);
  const strikes = g.strikes[me] ?? 0;
  const dauber = gearOf(snap, me)?.emblem;
  const blocked = strikes >= 3;
  const recentClaims = g.claims.slice(-4).reverse();

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => (g.strikes[id] ? <span className="text-xs text-bad" aria-label={`${g.strikes[id]} false claims`}>{'✗'.repeat(g.strikes[id]!)}</span> : null)} />
      <TurnBanner snap={{ ...snap, activePlayers: [] }} me={me} yourTurn="" waitingFor={g.finished ? 'All prizes claimed!' : `Calling numbers… ${g.remaining} left in the bag`} total={g.cfg.callSeconds} />
      {/* Phones: the number, then your ticket, then the reference board. */}
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-[13rem_1fr] lg:gap-6">
        <div className="flex flex-col items-center gap-3 max-lg:contents">
          <motion.div key={last} initial={{ scale: 0.4, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} className="mx-auto grid size-24 place-items-center lg:size-36 rounded-full border-4 border-ink bg-hi font-display text-5xl font-extrabold text-hi-ink lg:text-6xl shadow-ink" aria-live="assertive" aria-label={last ? `Number ${last}` : 'Waiting for the first number'}>
            {last ?? '–'}
          </motion.div>
          <p className="text-center text-sm text-ink-2 max-lg:-mt-3">Previous: {g.called.slice(-6, -1).reverse().join(', ') || '—'}</p>
          <div className="mx-auto grid grid-cols-10 gap-0.5 text-[11px] max-lg:order-last" aria-label="Called numbers board">
            {Array.from({ length: 90 }, (_, i) => i + 1).map((n) => (
              <span key={n} className={clsx('grid size-5 place-items-center rounded', called.has(n) ? 'bg-ink font-bold text-paper' : 'text-ink-3')}>
                {n}
              </span>
            ))}
          </div>
          <div className="w-full space-y-2 max-lg:order-1">
            <Toggle checked={autoDab} onChange={setAutoDab} label="Auto-mark my ticket" />
            <Toggle checked={speak} onChange={setSpeak} label="Caller’s voice" />
          </div>
        </div>
        <div className="min-w-0 space-y-5">
          {tickets.length === 0 && <p className="text-ink-2">You’re watching — tickets are private to each player.</p>}
          {tickets.map((t, ti) => (
            <div key={ti} className="space-y-3">
              <div>
                <table className="mx-auto w-full max-w-[28rem] table-fixed border-collapse rounded-xl bg-paper-2 shadow-ink" aria-label={`Ticket ${ti + 1}`}>
                  <tbody>
                    {t.map((row, r) => (
                      <tr key={r}>
                        {row.map((n, c) => (
                          <td key={c} className="border-2 border-ink/70 p-0">
                            {n === null ? (
                              <span className="block aspect-square w-full bg-paper-3" />
                            ) : (
                              <button
                                disabled={autoDab || !isPlayer}
                                onClick={() => {
                                  if (!called.has(n)) return setEarly((e) => ({ n, k: (e?.k ?? 0) + 1 }));
                                  setEarly(null);
                                  setDabbed((d) => { const x = new Set(d); if (x.has(n)) x.delete(n); else x.add(n); return x; });
                                }}
                                aria-pressed={isDabbed(n)}
                                className={clsx('relative grid aspect-square w-full place-items-center font-display text-sm font-bold sm:text-lg', isDabbed(n) && 'text-paper')}
                              >
                                {isDabbed(n) && <span className="stamp absolute inset-0.5 rounded-full bg-c-red/90" aria-hidden />}
                                {isDabbed(n) && dauber && <Sticker e={dauber} size={26} className="stamp absolute -right-1.5 -top-1.5 z-10" />}
                                <span key={early?.n === n ? early.k : 0} className={clsx('relative', early?.n === n && 'wiggle text-bad')}>{n}</span>
                              </button>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 min-h-6 text-center text-sm font-semibold text-bad" role="status">{early && t.flat().includes(early.n) ? `${early.n} hasn’t been called yet` : ''}</p>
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
