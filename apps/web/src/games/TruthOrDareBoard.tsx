import clsx from 'clsx';
import { motion } from 'framer-motion';
import type { TruthOrDareState } from '@recess/shared';
import { Button } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

export default function TruthOrDareBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<TruthOrDareState>) {
  const t = g.turn;
  const isMe = t?.player === me;
  const judging = g.phase === 'judge' && isPlayer && !isMe && t && t.judges[me] === undefined;
  const lastDone = g.history.at(-1);
  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => <span className="text-xs text-ink-3">{g.skipsLeft[id] ?? 0} skips</span>} />
      <TurnBanner
        snap={snap}
        me={me}
        yourTurn={g.phase === 'choose' ? 'Truth or dare?' : g.phase === 'perform' ? 'Your turn — go!' : 'Did they do it?'}
        waitingFor={t ? (g.phase === 'choose' ? `${nameOf(g.names, t.player)} is choosing…` : g.phase === 'perform' ? `${nameOf(g.names, t.player)} is on the spot` : 'Waiting for the votes…') : undefined}
        total={g.phase === 'perform' ? g.cfg.performSeconds : undefined}
      />
      <p className="text-center text-sm text-ink-3">Friends-only room. Anyone can skip — that’s what skips are for. Nobody has to do anything they’re not comfortable with.</p>

      {t && (
        <div className="mx-auto max-w-xl text-center">
          {g.phase === 'choose' && isMe && (
            <div className="grid grid-cols-2 gap-4">
              {(['truth', 'dare'] as const).map((k) => (
                <motion.button
                  key={k}
                  whileHover={{ rotate: k === 'truth' ? -2 : 2, y: -3 }}
                  disabled={pending}
                  onClick={() => void act({ type: 'choose', kind: k })}
                  className={clsx('grid h-40 place-items-center rounded-3xl border-2 border-ink font-display text-4xl font-extrabold shadow-ink', k === 'truth' ? 'bg-c-blue text-paper' : 'bg-c-red text-paper')}
                >
                  {k === 'truth' ? 'Truth' : 'Dare'}
                </motion.button>
              ))}
            </div>
          )}
          {g.phase !== 'choose' && t.prompt && (
            <motion.div key={t.prompt} initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} className={clsx('rounded-3xl border-2 border-ink p-8 shadow-ink', t.kind === 'truth' ? 'bg-c-blue/15' : 'bg-c-red/15')}>
              <p className="mb-2 text-sm font-bold uppercase text-ink-3">{t.kind === 'truth' ? 'Truth' : 'Dare'} for {nameOf(g.names, t.player)}</p>
              <p className="font-display text-3xl font-bold leading-snug">{t.prompt}</p>
            </motion.div>
          )}
          {g.phase === 'perform' && isMe && (
            <div className="mt-5 flex justify-center gap-3">
              <Button size="lg" variant="highlight" loading={pending} onClick={() => void act({ type: 'done' })}>I did it</Button>
              <Button size="lg" variant="secondary" disabled={(g.skipsLeft[me] ?? 0) <= 0} onClick={() => void act({ type: 'skip' })}>
                Skip ({g.skipsLeft[me] ?? 0} left)
              </Button>
            </div>
          )}
          {judging && (
            <div className="mt-5 space-y-3">
              <p className="font-semibold">Did {nameOf(g.names, t.player)} really do it?</p>
              <div className="flex justify-center gap-3">
                <Button size="lg" onClick={() => void act({ type: 'judge', ok: true })}>👍 Yes</Button>
                <Button size="lg" variant="secondary" onClick={() => void act({ type: 'judge', ok: false })}>👎 Nope</Button>
              </div>
            </div>
          )}
          {g.phase === 'judge' && !judging && <p className="mt-4 text-ink-2">{Object.keys(t.judges).length} vote{Object.keys(t.judges).length === 1 ? '' : 's'} in…</p>}
        </div>
      )}

      {lastDone && g.phase === 'choose' && (
        <p className="text-center text-ink-2" aria-live="polite">
          {nameOf(g.names, lastDone.player)}{' '}
          {lastDone.result === 'skipped' ? 'skipped their ' + lastDone.kind : lastDone.result === 'timeout' ? 'ran out of time' : lastDone.accepted ? `nailed the ${lastDone.kind}! +point` : `didn’t convince the room`}
        </p>
      )}
    </div>
  );
}
