import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BOT_PERSONAS, getGame, type BotLevel } from '@recess/shared';
import { emit } from '@/lib/socket';
import { ease, spring } from '@/lib/motion';
import { useLobbies } from '@/lib/queries';
import { serverNow, useRoom } from '@/stores/room';
import { useMe } from '@/stores/auth';
import { useUi } from '@/stores/ui';
import { Avatar, Button } from './ui';
import { GameThumb } from './GameCover';

/** Sit down at an open public table for a game, or open one. */
export function useJoinLobby() {
  const toast = useUi((s) => s.toast);
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const join = async (gameId: string): Promise<void> => {
    setBusy(gameId);
    const r = await emit<{ code: string; created: boolean }>('lobby:join', { gameId });
    setBusy(null);
    if (!r.ok) return void (r.busy ? useUi.getState().setBusy({ ...r.busy, retry: () => void join(gameId) }) : toast({ title: r.error, tone: 'bad' }));
    useRoom.getState().setQueue(null);
    if (r.data!.created) toast({ title: 'You opened a public table', body: 'Anyone can join. Add a bot if you’d rather not wait.' });
    navigate(`/r/${r.data!.code}`);
  };
  return { join, busy };
}

/** Look for one opponent. The search panel offers a lobby or a bot if nobody turns up. */
export function useFindOpponent() {
  const toast = useUi((s) => s.toast);
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const bot = async (gameId: string, level?: BotLevel): Promise<void> => {
    if (!level) return useUi.getState().setBotPick({ title: 'How tough a bot?', go: (l) => void bot(gameId, l) });
    setBusy(gameId);
    const r = await emit<{ code: string; person: boolean }>('bot:play', { gameId, level });
    setBusy(null);
    if (!r.ok) return void (r.busy ? useUi.getState().setBusy({ ...r.busy, retry: () => void bot(gameId, level) }) : toast({ title: r.error, tone: 'bad' }));
    useRoom.getState().setQueue(null);
    if (r.data!.person) toast({ title: 'A real opponent just turned up!', body: 'You’re playing them instead.', tone: 'good' });
    navigate(`/r/${r.data!.code}`);
  };
  const find = async (gameId: string): Promise<void> => {
    // Truth or Dare is never matched with strangers, so go straight to the bots.
    if (getGame(gameId)?.meta.privateOnly) return bot(gameId);
    setBusy(gameId);
    const r = await emit<{ matched: string | null }>('queue:join', { gameId });
    setBusy(null);
    if (!r.ok && r.busy) useUi.getState().setBusy({ ...r.busy, retry: () => void find(gameId) });
    else if (!r.ok) toast({ title: r.error, tone: 'bad' });
  };
  return {
    busy,
    bot,
    find,
    async stop() {
      await emit('queue:leave');
      useRoom.getState().setQueue(null);
    },
  };
}

/** Floating search panel, shown on every page while you're in the queue. */
export function OpponentSearch() {
  const queue = useRoom((s) => s.queue);
  return <AnimatePresence>{queue && <Panel key="search" queue={queue} />}</AnimatePresence>;
}

function Panel({ queue }: { queue: NonNullable<ReturnType<typeof useRoom.getState>['queue']> }) {
  const { data: me } = useMe();
  const { bot, stop, busy } = useFindOpponent();
  const { join, busy: joining } = useJoinLobby();
  const waiting = useLobbies(queue.offerBot).count(queue.gameId);
  const meta = getGame(queue.gameId)?.meta;
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 500);
    return () => clearInterval(t);
  }, []);
  const secs = Math.max(0, Math.floor((now - queue.since) / 1000));
  return (
    <motion.section
      role="dialog"
      aria-label="Finding an opponent"
      className="fixed inset-x-3 bottom-24 z-40 mx-auto max-w-md overflow-hidden rounded-3xl bg-paper-2 shadow-ink ring-2 ring-ink/15 lg:bottom-8"
      initial={{ y: 60, opacity: 0, scale: 0.96 }}
      animate={{ y: 0, opacity: 1, scale: 1 }}
      exit={{ y: 40, opacity: 0, transition: { duration: 0.2, ease } }}
      transition={spring.settle}
    >
      <div className="flex items-center gap-4 p-4 sm:p-5">
        <Radar avatar={me?.avatar ?? 'fox'} found={false} />
        <div className="min-w-0 flex-1" aria-live="polite">
          <p className="font-display text-xl font-bold">{queue.offerBot ? 'Nobody’s free just yet' : 'Looking for an opponent'}</p>
          <div className="flex items-center gap-1.5 text-sm text-ink-2">
            <GameThumb meta={getGame(queue.gameId)!.meta} className="size-8" />
            <span className="truncate">{meta?.name}</span>
            <span className="tabular-nums text-ink-3">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</span>
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={() => void stop()}>Stop</Button>
      </div>
      <AnimatePresence initial={false}>
        {queue.offerBot && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto', transition: { duration: 0.4, ease } }} exit={{ height: 0 }} className="overflow-hidden bg-hi text-hi-ink">
            <div className="flex flex-wrap items-center gap-3 p-4 sm:px-5">
              <span className="flex -space-x-3">
                {BOT_PERSONAS.slice(0, 3).map((p, i) => (
                  <motion.span key={p.name} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring.snap, delay: 0.12 + i * 0.07 }}>
                    <Avatar avatar={p.avatar} size={36} className="ring-2 ring-hi" />
                  </motion.span>
                ))}
              </span>
              <p className="min-w-40 flex-1 text-sm">Pick one of these, or keep this open and we’ll keep looking.</p>
              <div className="flex w-full gap-2">
                <Button size="sm" className="flex-1" loading={joining === queue.gameId} disabled={!!busy} onClick={() => void join(queue.gameId)}>Public lobby{waiting ? ` (${waiting})` : ''}</Button>
                <Button size="sm" className="flex-1" loading={busy === queue.gameId} disabled={!!joining} onClick={() => void bot(queue.gameId)}>Play a bot</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

function Radar({ avatar }: { avatar: string; found: boolean }) {
  return (
    <span className="relative grid size-16 shrink-0 place-items-center">
      {[0, 1].map((i) => (
        <span key={i} className="radar-ring absolute inset-0 rounded-full border-2 border-ink/40" style={{ animationDelay: `${i * 1.1}s` }} aria-hidden />
      ))}
      <Avatar avatar={avatar} size={40} />
    </span>
  );
}
