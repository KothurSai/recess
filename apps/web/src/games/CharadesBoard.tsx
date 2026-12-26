import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { CHARADES_EMOJI, CHARADES_GESTURES, type CharadesState, type CharadesTurn } from '@recess/shared';
import { Button, Countdown, Input } from '@/components/ui';
import { play } from '@/lib/sound';
import { Emblem, gearOf } from '@/components/Gear';
import { PlayerStrip, UpNext, TEAM_LABEL, playerById, type BoardProps } from './common';

type TurnView = Omit<CharadesTurn, 'prompt'> & { prompt: string | null; shape: number[]; packLabel: string };
type View = Omit<CharadesState, 'turn'> & { turn: TurnView | null };

const GESTURE_LABEL: Record<string, string> = {
  movie: '🎬 Movie', song: '🎵 Song', book: '📖 Book', show: '📺 Show', 'words-1': '1 word', 'words-2': '2 words', 'words-3': '3 words', 'words-4': '4 words',
  'words-5': '5 words', 'word-next': 'Next word', syllables: 'Syllables', 'sounds-like': 'Sounds like', 'small-word': 'Small word', 'whole-thing': 'Whole thing',
  longer: 'Longer', shorter: 'Shorter', yes: '✅ Yes', no: '❌ No', close: '🔥 Close!', opposite: 'Opposite', person: 'Person', place: 'Place', animal: 'Animal', action: 'Action',
};

export default function CharadesBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const t = g.turn;
  const name = (id: string) => playerById(snap, id)?.displayName ?? g.names[id] ?? 'Player';
  const isActor = t?.actor === me;
  const myTeam = g.teams ? (g.teams[0].includes(me) ? 0 : g.teams[1].includes(me) ? 1 : -1) : -1;
  const actorTeam = g.teams && t ? (g.teams[0].includes(t.actor) ? 0 : 1) : -1;
  const canGuess = isPlayer && !isActor && g.phase === 'acting' && (g.teams ? myTeam === actorTeam : true);

  const solved = useRef<string | null>(null);
  useEffect(() => {
    if (g.phase === 'reveal' && t && solved.current !== t.prompt) {
      solved.current = t.prompt;
      play(t.solvedBy ? 'win' : 'lose');
    }
  }, [g.phase, t]);

  if (!t) return null;
  return (
    <div className="space-y-6">
      {g.teams ? (
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((k) => (
            <div key={k} className={clsx('rounded-2xl border-2 p-3', actorTeam === k ? 'border-ink bg-paper-2' : 'border-rule')}>
              <div className="flex items-baseline justify-between">
                <p className="font-display text-lg font-bold">{TEAM_LABEL[k]}{myTeam === k && <span className="font-sans text-sm font-normal text-ink-3"> (your team)</span>}</p>
                <span className="font-hand text-4xl font-bold leading-none">{g.teamPoints[k]}</span>
              </div>
              <p className="name text-sm text-ink-2">{g.teams![k]!.map((id, i) => <span key={id}>{i > 0 && ', '}{name(id)} <Emblem look={gearOf(snap, id)} /></span>)}</p>
            </div>
          ))}
        </div>
      ) : (
        <PlayerStrip snap={snap} me={me} ids={Object.keys(g.names).filter((p) => !g.left.includes(p))} scores={g.points} />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-display text-xl font-bold sm:text-2xl">
          {g.phase === 'ready' && (isActor ? <span className="hl">You’re acting next!</span> : `${name(t.actor)} is getting ready to act`)}
          {g.phase === 'acting' && (isActor ? <span className="hl">Act it out — no words!</span> : canGuess ? <span className="hl">Guess what {name(t.actor)} is acting</span> : `${name(t.actor)} is acting for ${TEAM_LABEL[actorTeam as 0 | 1] ?? 'everyone'}`)}
          {g.phase === 'reveal' && (t.solvedBy ? `${name(t.solvedBy)} got it!` : 'Time’s up!')}
        </p>
        {g.phase === 'reveal' ? <UpNext deadline={snap.deadline}>{g.turnIndex + 1 < g.queue.length ? 'Next turn' : 'Final scores'}</UpNext> : <Countdown deadline={snap.deadline} total={g.phase === 'acting' ? g.cfg.turnSeconds : undefined} />}
      </div>

      {/* Prompt card */}
      <div key={`${g.history.length}${g.phase === 'reveal'}`} className="flip-in rounded-3xl border-2 border-ink/70 bg-paper-2 p-6 text-center shadow-ink">
        <p className="text-sm text-ink-3">{t.packLabel}</p>
        {t.prompt ? (
          <p className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">{t.prompt}</p>
        ) : (
          <p className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2" aria-label={`${t.shape.length} words: ${t.shape.join(', ')} letters`}>
            {t.shape.map((n, i) => (
              <span key={i} className="font-hand text-3xl tracking-[0.3em] text-ink-2">{'_'.repeat(n)}</span>
            ))}
          </p>
        )}
        {isActor && g.phase === 'ready' && (
          <div className="mt-5 space-y-2">
            <p className="text-ink-2">Only you can see this. Act on your video call, in the room, or with the clue board below.</p>
            <Button size="lg" variant="highlight" onClick={() => void act({ type: 'start' })} loading={pending}>Start my turn</Button>
          </div>
        )}
        {isActor && g.phase === 'acting' && (
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="secondary" size="sm" disabled={t.skipsLeft <= 0 || pending} onClick={() => void act({ type: 'skip' })}>
              Skip ({t.skipsLeft} left)
            </Button>
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => void act({ type: 'give-up' })}>Give up</Button>
          </div>
        )}
      </div>

      {/* Clues feed */}
      {t.clues.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Clues from the actor" aria-live="polite">
          {t.clues.map((c, i) => (
            <span key={i} className={clsx('stamp rounded-2xl border-2 bg-paper-2 px-3 py-1.5 text-xl', i === t.clues.length - 1 ? 'border-ink' : 'border-rule')}>
              {c.map((tok) => GESTURE_LABEL[tok] ?? tok).join(' ')}
            </span>
          ))}
        </div>
      )}

      {isActor && g.phase === 'acting' && <ClueBoard send={(tokens) => act({ type: 'clue', tokens })} />}
      {canGuess && <GuessBox act={act} pending={pending} />}
      <GuessFeed t={t} name={name} />
      {g.history.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-ink-2">Previous turns</summary>
          <ul className="mt-2 space-y-1">
            {g.history.map((h, i) => (
              <li key={i}>
                <strong>{name(h.actor)}</strong> acted <em>{h.prompt}</em> — {h.solvedBy ? `${name(h.solvedBy)} got it in ${h.seconds}s` : 'not guessed'}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function GuessBox({ act, pending }: { act(a: unknown): Promise<boolean>; pending: boolean }) {
  const [text, setText] = useState('');
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (text.trim() && (await act({ type: 'guess', text }))) setText('');
      }}
    >
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your guess" aria-label="Your guess" maxLength={60} autoComplete="off" autoFocus />
      <Button type="submit" loading={pending}>Guess</Button>
    </form>
  );
}

function GuessFeed({ t, name }: { t: TurnView; name(id: string): string }) {
  const recent = t.guesses.slice(-8).reverse();
  if (!recent.length) return null;
  return (
    <ul className="space-y-1" aria-label="Guesses">
      {recent.map((gs, i) => (
        <li key={`${gs.at}-${i}`} className={clsx('flex gap-2', gs.correct && 'font-bold text-good')}>
          <span className="text-ink-3">{name(gs.player)}:</span>
          <span className={clsx(!gs.correct && 'line-through decoration-bad/60')}>{gs.text}</span>
          {gs.correct && <span>✓</span>}
        </li>
      ))}
    </ul>
  );
}

function ClueBoard({ send }: { send(tokens: string[]): Promise<boolean> }) {
  const [draft, setDraft] = useState<string[]>([]);
  const add = (tok: string) => setDraft((d) => (d.length >= 8 ? d : [...d, tok]));
  return (
    <section className="space-y-3 rounded-2xl border-2 border-dashed border-rule p-4" aria-label="Clue board">
      <div className="flex min-h-12 flex-wrap items-center gap-2">
        {draft.length === 0 ? (
          <span className="text-ink-3">Build a clue from gestures and emoji — no letters allowed.</span>
        ) : (
          draft.map((t, i) => (
            <button key={i} onClick={() => setDraft((d) => d.filter((_, k) => k !== i))} className="rounded-xl bg-hi px-2 py-1 text-lg text-hi-ink" aria-label={`Remove ${t}`}>
              {GESTURE_LABEL[t] ?? t}
            </button>
          ))
        )}
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setDraft([])} disabled={!draft.length}>Clear</Button>
          <Button size="sm" disabled={!draft.length} onClick={async () => (await send(draft)) && setDraft([])}>Send clue</Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {CHARADES_GESTURES.map((g) => (
          <button key={g} onClick={() => add(g)} className="rounded-lg border border-rule bg-paper-2 px-2 py-1 text-sm font-semibold hover:border-ink">
            {GESTURE_LABEL[g] ?? g}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-10 gap-1 sm:grid-cols-[repeat(15,minmax(0,1fr))]">
        {CHARADES_EMOJI.map((e) => (
          <button key={e} onClick={() => add(e)} className="aspect-square rounded-lg text-2xl hover:bg-hi/50" aria-label={`Add ${e}`}>
            {e}
          </button>
        ))}
      </div>
    </section>
  );
}
