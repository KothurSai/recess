import { Medal } from '@/components/Moments';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { getGame, masteryFor } from '@recess/shared';
import { Avatar, PlayerName, Button, Empty, Spinner } from '@/components/ui';
import { GameCover } from '@/components/GameCover';
import { foilFor } from '@/lib/album';
import { ChallengeModal } from '@/components/Challenge';
import { ReportModal } from './Room';
import { api, ApiError, type MatchSummary } from '@/lib/api';
import { timeAgo, useProfile } from '@/lib/queries';
import { useMe } from '@/stores/auth';
import { useUi } from '@/stores/ui';

export default function Profile() {
  const { username = '' } = useParams();
  const { data: p, isLoading, error } = useProfile(username);
  const { data: me } = useMe();
  const qc = useQueryClient();
  const toast = useUi((s) => s.toast);
  const [reportOpen, setReportOpen] = useState(false);
  const [challenge, setChallenge] = useState(false);
  const [more, setMore] = useState<MatchSummary[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);

  if (isLoading) return <Spinner />;
  if (error || !p) return <Empty title={error instanceof ApiError && error.status === 404 ? 'No player with that username' : 'Couldn’t load this profile'} action={<Link to="/leaderboards" className="font-semibold underline">See the leaderboards</Link>} />;

  const canSocial = me && !me.isGuest && !p.isMe && !p.user.isGuest;
  const call = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast({ title: ok, tone: 'good' });
      qc.invalidateQueries({ queryKey: ['profile'] });
      qc.invalidateQueries({ queryKey: ['friends'] });
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
    }
  };
  const matches = [...p.matches, ...more];
  const best = p.games.filter((g) => g.mastery > 0 && getGame(g.gameId)).sort((a, b) => b.mastery - a.mastery).slice(0, 6);

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-center gap-5">
        <Avatar avatar={p.user.avatar} size={96} online={p.online} frame={p.cosmetics?.frame} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-5xl font-extrabold sm:text-6xl"><PlayerName name={p.user.displayName} colour={p.cosmetics?.nameColour} /></h1>
          <p className="text-ink-2">
            @{p.user.username}
            {p.user.isGuest ? ', guest' : `, level ${p.progress.level}`}
            {', joined '}
            {new Date(p.joinedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
          </p>
          {p.bio && <p className="mt-2 max-w-lg font-hand text-2xl">{p.bio}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {p.isMe && <Link to="/settings" className="press inline-flex h-11 items-center rounded-xl bg-paper-2 px-5 font-bold">Edit profile</Link>}
          {canSocial && !p.isFriend && (
            <Button onClick={() => void call(() => api('/api/friends/requests', { body: { username: p.user.username } }), 'Friend request sent')}>Add friend</Button>
          )}
          {canSocial && p.isFriend && <Button variant="highlight" onClick={() => setChallenge(true)}>Challenge</Button>}
          {canSocial && p.isFriend && <span className="inline-flex h-11 items-center rounded-xl bg-good/15 px-4 font-semibold text-good">Friends</span>}
          {me && !p.isMe && (
            <details className="relative">
              <summary className="grid size-11 cursor-pointer list-none place-items-center rounded-xl hover:bg-ink/5" aria-label="More options">⋯</summary>
              <div className="absolute right-0 z-10 mt-1 w-44 rounded-xl border-2 border-rule bg-paper-2 p-1 shadow-ink">
                {canSocial && p.isFriend && (
                  <button className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-ink/5" onClick={() => void call(() => api(`/api/friends/${p.user.id}`, { method: 'DELETE' }), 'Removed from friends')}>
                    Remove friend
                  </button>
                )}
                {canSocial && (
                  <button className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-ink/5" onClick={() => void call(() => api('/api/blocks', { body: { userId: p.user.id } }), `${p.user.displayName} is blocked`)}>
                    Block
                  </button>
                )}
                <button className="block w-full rounded-lg px-3 py-2 text-left text-sm text-bad hover:bg-bad/10" onClick={() => setReportOpen(true)}>Report</button>
              </div>
            </details>
          )}
        </div>
      </header>

      {!p.user.isGuest && (
        <section aria-label="Level progress" className="max-w-xl">
          <div className="mb-1 flex justify-between text-sm font-semibold text-ink-2">
            <span>Level {p.progress.level}</span>
            <span>{p.progress.into} / {p.progress.needed} XP to level {p.progress.level + 1}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-rule">
            <div className="h-full rounded-full bg-hi" style={{ width: `${(p.progress.into / p.progress.needed) * 100}%` }} />
          </div>
        </section>
      )}

      {best.length > 0 && (
        <section aria-labelledby="best-h">
          <div className="mb-5 flex items-baseline justify-between gap-3">
            <h2 id="best-h" className="font-display text-3xl font-extrabold">{p.isMe ? 'Your best cards' : 'Best cards'}</h2>
            {p.isMe && <Link to="/album" className="font-semibold underline decoration-2 underline-offset-4">Open the album</Link>}
          </div>
          <ul className="grid grid-cols-3 gap-4 sm:grid-cols-6">{best.map((g) => <li key={g.gameId}><Link to={`/games/${g.gameId}`} aria-label={getGame(g.gameId)!.meta.name} className="block"><GameCover meta={getGame(g.gameId)!.meta} foil={foilFor(g.mastery)} /></Link></li>)}</ul>
        </section>
      )}

      {/* Report card */}
      <section aria-labelledby="rc-h" className="overflow-hidden rounded-3xl border-2 border-[var(--edge)] bg-paper-2 shadow-[0_4px_0_var(--edge)]">
        <h2 id="rc-h" className="border-b-2 border-[var(--edge)] bg-hi px-5 py-3 font-display text-2xl font-extrabold text-hi-ink">Report card</h2>
        <dl className="grid grid-cols-2 divide-x-2 divide-y-2 divide-rule sm:grid-cols-4 sm:divide-y-0">
          {[
            ['Games played', p.totals.played],
            ['Wins', p.totals.wins],
            ['Win rate', `${p.totals.winRate}%`],
            ['Best streak', p.totals.bestWinStreak],
          ].map(([l, v]) => (
            <div key={l} className="px-5 py-4">
              <dt className="text-sm text-ink-3">{l}</dt>
              <dd className="font-hand text-5xl font-bold leading-none">{v}</dd>
            </div>
          ))}
        </dl>
        {p.games.length > 0 && (
          <div className="overflow-x-auto border-t-2 border-rule">
            <table className="w-full min-w-[32rem] text-left">
              <thead>
                <tr className="text-sm text-ink-3">
                  <th className="px-5 py-2 font-semibold">Subject</th>
                  <th className="px-3 py-2 font-semibold">Played</th>
                  <th className="px-3 py-2 font-semibold">W / L / D</th>
                  <th className="px-3 py-2 font-semibold">Win rate</th>
                  <th className="px-3 py-2 font-semibold">Best score</th>
                  <th className="px-3 py-2 font-semibold">Vs bots</th>
                  <th className="px-3 py-2 font-semibold">Mastery</th>
                </tr>
              </thead>
              <tbody>
                {p.games.map((g) => (
                  <tr key={g.gameId} className="border-t border-rule">
                    <td className="px-5 py-2 font-semibold">{getGame(g.gameId)?.meta.name ?? g.gameId}</td>
                    <td className="px-3 py-2">{g.played}</td>
                    <td className="px-3 py-2">{g.wins} / {g.losses} / {g.draws}</td>
                    <td className="px-3 py-2 font-hand text-2xl font-bold">{g.winRate}%</td>
                    <td className="px-3 py-2">{g.bestScore}</td>
                    <td className="px-3 py-2">{g.botPlayed ? `${g.botWins} of ${g.botPlayed} won` : '–'}</td>
                    <td className="px-3 py-2 font-semibold">{masteryFor(g.mastery).name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="ach-h">
        <h2 id="ach-h" className="mb-4 font-display text-2xl font-bold">
          Badges <span className="text-base font-normal text-ink-3">{p.achievements.filter((a) => a.unlockedAt).length} of {p.achievements.length}</span>
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {p.achievements.map((a) => (
            <li key={a.id} className={clsx('flex flex-col items-center rounded-2xl border-2 p-4 text-center', a.unlockedAt ? 'border-[var(--edge)] bg-paper-2 shadow-[0_3px_0_var(--edge)]' : 'border-dashed border-rule text-ink-3')} title={a.description}>
              <Medal icon={a.icon} xp={a.xp} size={84} locked={!a.unlockedAt} />
              <p className="mt-3 font-bold leading-tight">{a.name}</p>
              <p className="text-xs opacity-80">{a.unlockedAt ? `Unlocked ${timeAgo(a.unlockedAt)}` : a.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="mh-h">
        <h2 id="mh-h" className="mb-4 font-display text-2xl font-bold">Match history</h2>
        {matches.length === 0 ? (
          <p className="text-ink-2">{p.isMe ? 'Play a game and it’ll show up here.' : 'No matches yet.'}</p>
        ) : (
          <ul className="divide-y-2 divide-rule rounded-2xl border-2 border-rule bg-paper-2">
            {matches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <span className={clsx('w-14 font-hand text-2xl font-bold', m.result === 'win' ? 'text-good' : m.result === 'loss' ? 'text-bad' : 'text-ink-2')}>
                  {m.result === 'win' ? 'Won' : m.result === 'loss' ? 'Lost' : 'Draw'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{getGame(m.gameId)?.meta.name}</p>
                  <p className="truncate text-sm text-ink-2">{m.summary}{m.bots?.length ? ` (with ${m.bots.join(', ')}, bot${m.bots.length > 1 ? 's' : ''})` : ''}</p>
                </div>
                <div className="flex -space-x-2">
                  {m.players.slice(0, 5).map((pl) => (
                    <Link key={pl.userId} to={`/u/${pl.username}`} title={pl.name}>
                      <Avatar avatar={pl.avatar} size={28} className="ring-2 ring-paper-2" />
                    </Link>
                  ))}
                </div>
                {m.replay && p.isMe && <Link to={`/replay/${m.id}`} className="text-sm font-semibold underline decoration-2 underline-offset-4">Replay</Link>}
                <span className="w-24 text-right text-sm text-ink-3">{timeAgo(m.endedAt)}</span>
                {m.xp > 0 && p.isMe && <span className="text-sm font-semibold text-ink-2">+{m.xp} XP</span>}
              </li>
            ))}
          </ul>
        )}
        {p.isMe && matches.length >= 10 && matches.length % 10 === 0 && (
          <Button
            variant="secondary"
            className="mt-4"
            loading={loadingMore}
            onClick={async () => {
              setLoadingMore(true);
              const last = matches[matches.length - 1]!;
              const r = await api<{ matches: MatchSummary[] }>(`/api/me/matches?before=${encodeURIComponent(last.endedAt)}`);
              setMore((m) => [...m, ...r.matches]);
              setLoadingMore(false);
            }}
          >
            Load older matches
          </Button>
        )}
      </section>
      <ChallengeModal friend={challenge ? p.user : null} onClose={() => setChallenge(false)} />
      <ReportModal player={reportOpen ? { id: p.user.id, displayName: p.user.displayName } : null} onClose={() => setReportOpen(false)} />
    </div>
  );
}
