import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { FACTS, type TwentyQState } from '@recess/shared';
import { Button, Input } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

type View = Omit<TwentyQState, 'secret'> & { secret: string | null };

const KINDS = [
  { value: 'animal', label: 'Animal' },
  { value: 'thing', label: 'Thing' },
  { value: 'place', label: 'Place' },
  { value: 'person', label: 'Person / job' },
] as const;

const ANSWER_LABEL: Record<string, string> = { yes: 'Yes', no: 'No', sometimes: 'Sometimes', unknown: 'Don’t know', correct: 'Correct!', wrong: 'Wrong' };

export default function TwentyQBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const [secret, setSecret] = useState('');
  const [kind, setKind] = useState<string>('animal');
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'ask' | 'guess'>('ask');
  const logRef = useRef<HTMLOListElement>(null);
  const iAnswer = g.answerer === me;
  const myAsk = isPlayer && g.phase === 'asking' && snap.activePlayers.includes(me);
  const pendingQ = g.log.at(-1);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [g.log.length]);
  const left = g.cfg.questions - g.used;
  const botAnswers = !!snap.players.find((p) => p.id === g.answerer)?.isBot;
  const asked = new Set(g.log.map((e) => e.text));
  // Broad questions first, then a few fresh ones each turn.
  const open = FACTS.filter((f) => !asked.has(f.q));
  const ideas = [...open.slice(0, 2), ...open.slice(2 + ((g.used * 3) % Math.max(1, open.length - 2)))].slice(0, botAnswers ? 6 : 3).map((f) => f.q);

  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => (id === g.answerer ? <span className="text-xs font-semibold text-ink-3">knows the secret</span> : null)} />
      <TurnBanner
        snap={snap}
        me={me}
        yourTurn={g.phase === 'secret' ? 'Think of something secret' : g.phase === 'answering' ? 'Answer the question' : 'Your question'}
        waitingFor={g.phase === 'secret' ? `${nameOf(g.names, g.answerer)} is thinking of something…` : g.phase === 'reveal' ? (g.solvedBy ? `${nameOf(g.names, g.solvedBy)} got it!` : 'Nobody got it!') : undefined}
        total={g.cfg.turnSeconds}
        upNext={g.phase === 'reveal' && (g.round + 1 < g.players.length ? 'Next round coming up…' : 'Final scores coming up…')}
      >
        {g.phase !== 'secret' && <span key={left} className={clsx('stamp rounded-full px-3 py-1 font-display font-bold', left <= 5 ? 'bg-bad/15 text-bad' : 'bg-paper-3')}>{left} questions left</span>}
      </TurnBanner>

      {g.phase === 'secret' && iAnswer && (
        <form
          className="mx-auto max-w-md space-y-3 rounded-2xl border-2 border-rule p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ type: 'secret', secret, kind })) setSecret('');
          }}
        >
          <p className="font-display text-lg font-bold">What are you thinking of?</p>
          <div className="flex flex-wrap gap-1.5">
            {KINDS.map((k) => (
              <button type="button" key={k.value} onClick={() => setKind(k.value)} aria-pressed={kind === k.value} className={clsx('rounded-full border-2 px-3 py-1 text-sm font-semibold', kind === k.value ? 'border-ink bg-ink text-paper' : 'border-rule')}>
                {k.label}
              </button>
            ))}
          </div>
          <Input value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="e.g. Elephant" maxLength={40} aria-label="Your secret" autoComplete="off" />
          <div className="flex gap-2">
            <Button type="submit" disabled={secret.trim().length < 2} loading={pending}>Keep it secret</Button>
            <Button type="button" variant="secondary" onClick={() => void act({ type: 'random' })}>Pick one for me</Button>
          </div>
        </form>
      )}

      {g.phase !== 'secret' && (
        <div className="grid gap-5 md:grid-cols-[1fr_18rem]">
          <ol ref={logRef} className="max-h-[26rem] space-y-2 overflow-y-auto rounded-2xl border-2 border-rule bg-paper-2 p-4" aria-label="Questions so far" aria-live="polite">
            {g.kind && <li className="text-sm text-ink-3">It’s a kind of: <b>{KINDS.find((k) => k.value === g.kind)?.label ?? g.kind}</b></li>}
            {g.log.length === 0 && <li className="text-ink-3">No questions yet. Start broad: “Is it alive?”</li>}
            {g.log.map((e, i) => (
              <li key={i} className="rise flex items-start justify-between gap-3">
                <span>
                  <span className="text-sm text-ink-3">{nameOf(g.names, e.player)}{e.kind === 'guess' ? ' guessed' : ''}: </span>
                  <span className={clsx(e.kind === 'guess' && 'font-semibold')}>{e.text}</span>
                </span>
                {e.answer ? (
                  <span className={clsx('stamp shrink-0 rounded-full px-2.5 py-0.5 text-sm font-bold', e.answer === 'yes' || e.answer === 'correct' ? 'bg-good/15 text-good' : e.answer === 'no' || e.answer === 'wrong' ? 'bg-bad/15 text-bad' : 'bg-paper-3')}>
                    {ANSWER_LABEL[e.answer]}
                  </span>
                ) : (
                  <span className="shrink-0 text-sm text-ink-3">…</span>
                )}
              </li>
            ))}
          </ol>
          <aside className="space-y-3">
            {iAnswer && g.secret && g.phase !== 'reveal' && g.phase !== 'done' && (
              <p className="rounded-xl bg-hi/40 p-3 dark:bg-hi/15 text-center">
                Your secret: <b>{g.secret}</b>
              </p>
            )}
            {(g.phase === 'reveal' || g.phase === 'done') && g.secret && (
              <p className="flip-in rounded-xl bg-paper-3 p-3 text-center text-lg">
                It was <b className="hl">{g.secret}</b>
              </p>
            )}
            {g.phase === 'answering' && iAnswer && pendingQ && (
              <div key={g.log.length} className="rise space-y-2 rounded-2xl border-2 border-ink/70 p-4">
                <p className="font-semibold">“{pendingQ.text}”</p>
                <div className="grid grid-cols-2 gap-2">
                  {(pendingQ.kind === 'guess' ? (['correct', 'wrong'] as const) : (['yes', 'no', 'sometimes', 'unknown'] as const)).map((a) => (
                    <Button key={a} size="sm" variant={a === 'yes' || a === 'correct' ? 'primary' : 'secondary'} onClick={() => void act({ type: 'answer', answer: a })}>
                      {ANSWER_LABEL[a]}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {myAsk && (
              <form
                className="space-y-2 rounded-2xl border-2 border-ink/70 p-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (text.trim() && (await act({ type: mode, text: text.trim() }))) setText('');
                }}
              >
                <div className="flex gap-1" role="tablist">
                  {(['ask', 'guess'] as const).map((m) => (
                    <button type="button" key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={clsx('flex-1 rounded-lg py-1.5 text-sm font-semibold', mode === m ? 'bg-ink text-paper' : 'bg-paper-3')}>
                      {m === 'ask' ? 'Ask yes/no' : 'Make a guess'}
                    </button>
                  ))}
                </div>
                <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'ask' ? 'Is it bigger than a car?' : 'Is it a giraffe?'} maxLength={mode === 'ask' ? 120 : 60} aria-label={mode === 'ask' ? 'Question' : 'Guess'} autoComplete="off" />
                <Button type="submit" className="w-full" disabled={!text.trim()} loading={pending}>
                  {mode === 'ask' ? 'Ask' : 'Guess'}
                </Button>
                <p className="text-xs text-ink-3">Guesses use up a question too.</p>
                {mode === 'ask' && ideas.length > 0 && (
                  <div className="space-y-1.5 border-t-2 border-rule pt-3">
                    <p className="text-xs text-ink-2">{botAnswers ? 'Bots understand these best:' : 'Stuck? Try one of these:'}</p>
                    {ideas.map((q) => (
                      <button key={q} type="button" onClick={() => void act({ type: 'ask', text: q })} disabled={pending} className="block w-full rounded-lg bg-paper-3 px-3 py-1.5 text-left text-sm font-semibold hover:bg-hi hover:text-hi-ink">
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </form>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
