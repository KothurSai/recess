import { shareLink } from '@/lib/share';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getGame, type Replay as ReplayData, type RoomSnapshot } from '@recess/shared';
import { Button, Empty, PageHeader, Segmented, Spinner } from '@/components/ui';
import { BOARDS } from '@/games/registry';
import { api } from '@/lib/api';
import { useUi } from '@/stores/ui';

const nothing = async () => false;

/** Watch a finished match again, move by move, on the same board it was played on. */
export default function Replay() {
  const { id, token } = useParams();
  const { data, isLoading, error } = useQuery({ queryKey: ['replay', id ?? token], queryFn: () => api<ReplayData>(id ? `/api/matches/${id}/replay` : `/api/replays/${token}`), retry: false, staleTime: Infinity });
  if (isLoading) return <Spinner />;
  if (!data || !getGame(data.gameId)) return <Empty title={error?.message ?? 'This replay can’t be shown'} action={<Link to="/games" className="font-semibold underline">Browse games</Link>} />;
  return <Player r={data} matchId={id} />;
}

function Player({ r, matchId }: { r: ReplayData; matchId?: string }) {
  const last = r.frames.length - 1;
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const Board = BOARDS[r.gameId];
  const go = useCallback((n: number) => setAt(Math.max(0, Math.min(last, n))), [last]);

  useEffect(() => {
    if (!playing) return;
    if (at >= last) return setPlaying(false);
    const t = setTimeout(() => go(at + 1), 1100 / speed);
    return () => clearTimeout(t);
  }, [playing, at, last, speed, go]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,button,select,textarea,a')) return;
      if (e.key === 'ArrowRight') go(at + 1);
      else if (e.key === 'ArrowLeft') go(at - 1);
      else if (e.key === ' ') setPlaying((p) => !p);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [at, go]);

  const frame = r.frames[at]!;
  // The boards expect a live room, so describe one in which nobody is waiting for anything.
  const snap = useMemo<RoomSnapshot>(
    () => ({
      code: '', gameId: r.gameId, hostId: '', isPrivate: true, stake: 0, status: 'playing', config: {}, maxPlayers: r.seats.length, version: at, game: frame.v, activePlayers: frame.a, deadline: null, serverNow: Date.parse(r.endedAt), outcome: null, rematchVotes: [], matchId: null,
      players: r.seats.map((s) => ({ id: s.id, username: s.username ?? '', displayName: s.name, avatar: s.avatar, isGuest: !s.username, isBot: s.bot, ready: true, connected: true, team: s.team, spectator: false })),
    }),
    [r, at, frame],
  );
  if (!Board) return null;
  const btn = 'grid size-11 shrink-0 place-items-center rounded-xl border-2 border-ink/80 bg-paper-2 disabled:opacity-40';
  return (
    <div className="space-y-5">
      <PageHeader title={`${getGame(r.gameId)!.meta.name} replay`} sub={`${r.summary}. Played ${new Date(r.endedAt).toLocaleDateString(undefined, { dateStyle: 'long' })}.`}>
        {matchId && <Share id={matchId} token={r.shareToken ?? null} />}
      </PageHeader>
      <div className="sticky top-14 z-20 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-rule bg-paper p-3 lg:top-4">
        <button className={btn} onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous move"><Icon d="M15 5 8 12l7 7" /></button>
        <button className={btn} onClick={() => { if (at >= last) setAt(0); setPlaying(!playing || at >= last); }} aria-label={playing ? 'Pause' : 'Play'}><Icon d={playing ? 'M9 5v14M15 5v14' : 'M8 5l11 7-11 7z'} /></button>
        <button className={btn} onClick={() => go(at + 1)} disabled={at === last} aria-label="Next move"><Icon d="m9 5 7 7-7 7" /></button>
        <input type="range" min={0} max={last} value={at} onChange={(e) => { setPlaying(false); go(Number(e.target.value)); }} aria-label="Move" aria-valuetext={`Move ${at} of ${last}`} className="h-11 min-w-40 flex-1 accent-[var(--ink)]" />
        <span className="w-24 text-right tabular-nums">{at} of {last}</span>
        <Segmented label="Speed" value={speed} onChange={setSpeed} options={[{ value: 1, label: '1×' }, { value: 2, label: '2×' }, { value: 4, label: '4×' }]} />
      </div>
      <section className="rounded-3xl border-2 border-ink/15 bg-paper/80 p-4 sm:p-6" aria-label="Game">
        <div inert>
          <Suspense fallback={<Spinner />}>
            <Board game={frame.v as never} snap={snap} me="" isPlayer={false} act={nothing} send={nothing} pending={false} />
          </Suspense>
        </div>
      </section>
    </div>
  );
}

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;

function Share({ id, token }: { id: string; token: string | null }) {
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const set = async (on: boolean) => {
    try {
      const { shareToken } = await api<{ shareToken: string | null }>(`/api/matches/${id}/replay/share`, { body: { on } });
      qc.setQueryData<ReplayData>(['replay', id], (r) => r && { ...r, shareToken });
      if (!shareToken) return toast({ title: 'The link no longer works' });
      const link = shareLink(`/shared/${shareToken}`);
      await navigator.clipboard.writeText(link).then(() => toast({ title: 'Link copied', body: 'Anyone with it can watch, until you turn it off.', tone: 'good' }), () => toast({ title: link }));
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
    }
  };
  return (
    <div className="flex gap-2">
      <Button variant="secondary" onClick={() => void set(true)}>{token ? 'Copy link' : 'Share a link'}</Button>
      {token && <Button variant="ghost" onClick={() => void set(false)}>Turn link off</Button>}
    </div>
  );
}
