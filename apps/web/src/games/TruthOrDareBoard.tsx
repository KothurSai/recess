import { useState } from 'react';
import clsx from 'clsx';
import { AnimatePresence, motion } from 'framer-motion';
import type { TruthOrDareState } from '@recess/shared';
import { Avatar, Button } from '@/components/ui';
import { Sticker } from '@/components/Sticker';
import { ease, spring } from '@/lib/motion';
import { PlayerStrip, TurnBanner, playerById, type BoardProps } from './common';
import { nameOf } from './kit';

/** Starters for anyone staring at an empty box. */
const NUDGE = {
  truth: ['What’s the last thing you pretended to understand?', 'Whose homework did you copy the most?', 'What’s the worst gift you’ve ever smiled about?', 'What rumour did you start by accident?'],
  dare: ['Do your best impression of a teacher we all know.', 'Talk like a cricket commentator until your next turn.', 'Let the room pick your next profile picture.', 'Sing the chorus of the last song you played.'],
};

export default function TruthOrDareBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<TruthOrDareState>) {
  const t = g.turn;
  const isMe = t?.player === me;
  const asking = g.phase === 'write' && t?.asker === me;
  const judging = g.phase === 'judge' && isPlayer && !isMe && t && t.judges[me] === undefined;
  const lastDone = g.history.at(-1);
  const who = t && nameOf(g.names, t.player);
  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => <span className="text-xs text-ink-3">{g.skipsLeft[id] ?? 0} skips</span>} />
      <TurnBanner
        snap={snap}
        me={me}
        yourTurn={g.phase === 'choose' ? 'Truth or dare?' : g.phase === 'write' ? `Ask ${who} anything` : g.phase === 'perform' ? 'Your turn. Go!' : 'Did they do it?'}
        waitingFor={t ? (g.phase === 'choose' ? `${who} is choosing…` : g.phase === 'write' ? `${nameOf(g.names, t.asker!)} is thinking up a ${t.kind}…` : g.phase === 'perform' ? `${who} is on the spot` : 'Waiting for the votes…') : undefined}
        total={g.phase === 'perform' ? g.cfg.performSeconds : g.phase === 'write' ? 45 : undefined}
      />

      {t && (
        <div className="mx-auto max-w-xl text-center">
          {g.phase === 'choose' && isMe && (
            <div className="grid grid-cols-2 gap-4">
              {(['truth', 'dare'] as const).map((k, i) => (
                <motion.button
                  key={k}
                  initial={{ rotateY: 90, opacity: 0 }}
                  animate={{ rotateY: 0, opacity: 1 }}
                  transition={{ ...spring.heavy, delay: i * 0.1 }}
                  whileHover={{ rotate: k === 'truth' ? -3 : 3, y: -6 }}
                  disabled={pending}
                  onClick={() => void act({ type: 'choose', kind: k })}
                  className={clsx('press flex h-52 flex-col items-center justify-center gap-3 rounded-3xl sm:h-60', k === 'truth' ? 'bg-[#2f63e6]' : 'bg-[#d63b34]')}
                >
                  <Sticker e={k === 'truth' ? '🤫' : '🔥'} size={84} />
                  <span className="poster text-5xl">{k === 'truth' ? 'Truth' : 'Dare'}</span>
                </motion.button>
              ))}
            </div>
          )}
          {g.phase === 'choose' && !isMe && (
            <motion.div key={t.player} initial={{ rotate: -720, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ duration: 1.1, ease }} className="mx-auto w-fit"><Avatar avatar={playerById(snap, t.player)?.avatar ?? 'chalk'} size={150} /></motion.div>
          )}
          {asking && <Ask key={g.history.length} kind={t.kind!} who={who!} act={act} pending={pending} />}
          {g.phase === 'write' && !asking && (
            <div className={clsx('rounded-3xl border-2 border-[var(--edge)] p-8', t.kind === 'truth' ? 'bg-[#2f63e6]' : 'bg-[#d63b34]')}>
              <p className="poster text-4xl">{t.kind === 'truth' ? 'Truth' : 'Dare'}</p>
              <p className="mt-4 text-lg font-semibold text-white">{nameOf(g.names, t.asker!)} is writing{isMe ? ' yours. Brace yourself.' : '…'}</p>
              <p className="mt-3 flex justify-center gap-2" aria-hidden>{[0, 1, 2].map((i) => <motion.span key={i} className="size-3 rounded-full bg-white" animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.15 }} />)}</p>
            </div>
          )}
          <AnimatePresence mode="wait">
            {(g.phase === 'perform' || g.phase === 'judge') && t.prompt && (
              <motion.div key={t.prompt} initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={spring.settle} className="overflow-hidden rounded-3xl border-2 border-[var(--edge)] bg-paper-2 shadow-[0_5px_0_var(--edge)]">
                <div className={clsx('flex items-center justify-between px-6 py-3 text-white', t.kind === 'truth' ? 'bg-[#2f63e6]' : 'bg-[#d63b34]')}><span className="poster text-2xl">{t.kind === 'truth' ? 'Truth' : 'Dare'}</span><span className="font-bold">for {who}</span></div>
                <p className="px-6 pb-3 pt-7 font-display text-3xl font-extrabold leading-snug">{t.prompt}</p>
                <p className="pb-6 text-sm text-ink-3">{t.written ? `Asked by ${nameOf(g.names, t.asker!)}` : 'From the pack'}</p>
              </motion.div>
            )}
          </AnimatePresence>
          {g.phase === 'perform' && isMe && (
            <div className="mt-6 flex justify-center gap-3">
              <Button size="lg" variant="highlight" loading={pending} onClick={() => void act({ type: 'done' })}>I did it</Button>
              <Button size="lg" variant="secondary" disabled={(g.skipsLeft[me] ?? 0) <= 0} onClick={() => void act({ type: 'skip' })}>
                Skip ({g.skipsLeft[me] ?? 0} left)
              </Button>
            </div>
          )}
          {judging && (
            <div className="mt-6 space-y-3">
              <p className="font-display text-xl font-extrabold">Did {who} really do it?</p>
              <div className="flex justify-center gap-3">
                <Button size="lg" variant="highlight" onClick={() => void act({ type: 'judge', ok: true })}>👍 Yes</Button>
                <Button size="lg" variant="secondary" onClick={() => void act({ type: 'judge', ok: false })}>👎 Nope</Button>
              </div>
            </div>
          )}
          {g.phase === 'judge' && !judging && <p className="mt-4 text-ink-2">{Object.keys(t.judges).length} vote{Object.keys(t.judges).length === 1 ? '' : 's'} in…</p>}
        </div>
      )}

      {lastDone && (g.phase === 'choose' || g.phase === 'done') && (
        <p className={clsx('text-center font-semibold', g.phase === 'done' ? 'font-display text-2xl' : 'text-ink-2')} aria-live="polite">
          {nameOf(g.names, lastDone.player)}{' '}
          {lastDone.result === 'skipped' ? `skipped their ${lastDone.kind}.` : lastDone.result === 'timeout' ? 'ran out of time.' : lastDone.accepted ? `nailed the ${lastDone.kind}!` : 'didn’t convince the room.'}
        </p>
      )}
      <p className="text-center text-sm text-ink-3">Friends-only room. Skip anything you’re not comfortable with. That’s what skips are for.</p>
    </div>
  );
}

function Ask({ kind, who, act, pending }: { kind: 'truth' | 'dare'; who: string; act: BoardProps['act']; pending: boolean }) {
  const [text, setText] = useState('');
  return (
    <form className="panel p-5 text-left" onSubmit={(e) => { e.preventDefault(); if (text.trim().length >= 5) void act({ type: 'write', text }); }}>
      <label htmlFor="tod-ask" className="font-display text-2xl font-extrabold">{who} picked {kind}. {kind === 'truth' ? 'What do you want to know?' : 'What should they do?'}</label>
      <textarea id="tod-ask" autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={140} rows={3} placeholder={kind === 'truth' ? 'Ask a question…' : 'Set a dare…'} className="mt-3 w-full rounded-xl border-2 border-rule bg-paper-2 p-3 text-lg focus:outline-none focus-visible:border-c-blue" />
      <div className="mt-2 flex flex-wrap gap-2">
        {NUDGE[kind].map((n) => <button key={n} type="button" onClick={() => setText(n)} className="rounded-full border-2 border-rule px-3 py-1 text-left text-sm font-semibold text-ink-2 hover:border-[var(--edge)] hover:text-ink">{n}</button>)}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button type="submit" size="lg" variant="highlight" loading={pending} disabled={text.trim().length < 5}>Ask it</Button>
        <Button type="button" size="lg" variant="secondary" disabled={pending} onClick={() => void act({ type: 'pack' })}>Use one from the pack</Button>
      </div>
    </form>
  );
}
