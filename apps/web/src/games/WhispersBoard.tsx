import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import type { WhispersState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

type View = Omit<WhispersState, 'chains'> & { chains: WhispersState['chains'] | number[]; incoming?: string | null };

export default function WhispersBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const [text, setText] = useState('');
  useEffect(() => {
    setText('');
  }, [g.step, g.phase === 'write']);
  const writing = g.phase === 'write-first' || g.phase === 'write';
  const done = g.submitted.includes(me);
  const revealed = g.phase === 'reveal' || g.phase === 'done';
  const chains = revealed ? (g.chains as WhispersState['chains']) : null;
  const myVote = g.votes[me];
  const tally = (c: number, st: number) => Object.values(g.votes).filter((v) => v.chain === c && v.step === st).length;

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} extra={(id) => (writing && g.submitted.includes(id) ? <span aria-label="passed it on">✓</span> : null)} />
      <TurnBanner
        snap={snap}
        me={me}
        yourTurn={g.phase === 'write-first' ? 'Write an opening message' : g.phase === 'write' ? 'Write down what you heard' : 'Vote for the funniest line'}
        waitingFor={g.phase === 'peek' ? 'Memorise it…' : undefined}
        total={g.phase === 'peek' ? g.cfg.peekSeconds : g.phase === 'reveal' ? g.cfg.voteSeconds : g.cfg.writeSeconds}
      >
        {!revealed && <span className="text-sm font-semibold text-ink-2">Pass {g.step + 1} of {g.players.length}</span>}
      </TurnBanner>

      {g.phase === 'peek' && (
        <div className="mx-auto max-w-xl text-center">
          <p className="mb-3 text-ink-2">Someone whispers to you…</p>
          <motion.p initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="rounded-3xl bg-hi px-6 py-8 font-hand text-4xl font-bold leading-snug text-hi-ink shadow-ink">
            {g.incoming ?? '…'}
          </motion.p>
          <p className="mt-3 text-sm text-ink-3">It disappears in a few seconds. Then write it down from memory.</p>
        </div>
      )}

      {writing && isPlayer && !done && (
        <form
          className="mx-auto max-w-xl space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (text.trim()) await act({ type: 'write', text: text.trim() });
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={140}
            rows={3}
            autoFocus
            placeholder={g.phase === 'write-first' ? 'The headmaster keeps a pet crocodile in his drawer' : 'What did they say?'}
            aria-label="Your message"
            className="w-full rounded-2xl border-2 border-ink/70 bg-paper-2 p-4 font-hand text-3xl leading-snug"
          />
          <div className="flex items-center justify-between">
            <span className="text-sm text-ink-3">{text.length}/140</span>
            <Button type="submit" disabled={!text.trim()} loading={pending}>Pass it on</Button>
          </div>
        </form>
      )}
      {writing && done && <p className="text-center text-ink-2">Passed on. Waiting for {g.players.length - g.left.length - g.submitted.length} more…</p>}

      {chains && (
        <div className="grid gap-4 md:grid-cols-2">
          {chains.map((chain, c) => (
            <section key={c} className="rounded-2xl border-2 border-rule bg-paper-2 p-4" aria-label={`Message ${c + 1}`}>
              <ol className="space-y-2">
                {chain.map((line, st) => {
                  const own = line.author === me;
                  const votes = tally(c, st);
                  const chosen = myVote?.chain === c && myVote.step === st;
                  return (
                    <li key={st} className="flex items-start gap-2">
                      <span className="mt-1 shrink-0 text-xs font-semibold text-ink-3">{st === 0 ? 'Start' : `→ ${st}`}</span>
                      <div className="flex-1">
                        <p className={clsx('font-hand text-2xl leading-tight', st === chain.length - 1 && 'font-bold')}>{line.text}</p>
                        <p className="text-xs text-ink-3">
                          {nameOf(g.names, line.author)}
                          {line.auto && ' (ran out of time)'}
                          {votes > 0 && <b className="ml-2 text-ink">★ {votes}</b>}
                        </p>
                      </div>
                      {g.phase === 'reveal' && isPlayer && !own && (
                        <button onClick={() => void act({ type: 'vote', chain: c, step: st })} aria-pressed={chosen} aria-label="Vote for this line" className={clsx('shrink-0 rounded-full border-2 px-2 py-0.5 text-sm', chosen ? 'border-ink bg-hi text-hi-ink' : 'border-rule hover:border-ink')}>
                          ★
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
