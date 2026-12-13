import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { listGameMeta } from '@recess/shared';
import { Avatar, Empty, PageHeader, Segmented, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useMe } from '@/stores/auth';

type Scope = 'global' | 'weekly' | 'season' | 'friends';
interface Entry { rank: number; user: { id: string; username: string; displayName: string; avatar: string; level: number }; value: number; wins: number; played: number }
interface Board { scope: Scope; metric: 'xp' | 'wins' | 'points'; period: string | null; entries: Entry[] }

const METRIC: Record<Board['metric'], string> = { xp: 'XP', wins: 'Wins', points: 'Points' };

export default function Leaderboards() {
  const { data: me } = useMe();
  const [scope, setScope] = useState<Scope>('weekly');
  const [game, setGame] = useState('all');
  const canFriends = !!me && !me.isGuest;
  const { data, isLoading, error } = useQuery({
    queryKey: ['leaderboards', scope, game],
    queryFn: () => api<Board>(`/api/leaderboards?scope=${scope}&game=${game}`),
    enabled: scope !== 'friends' || canFriends,
  });
  const podium = data?.entries.slice(0, 3) ?? [];

  return (
    <div>
      <PageHeader title="Leaderboards" sub={scope === 'weekly' ? 'Wins are worth 3 points, draws 1. Resets every Monday.' : scope === 'season' ? 'This season runs for the quarter. Same points as weekly.' : 'Ranked by total XP — or wins for a single game.'} />
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <Segmented
          label="Leaderboard"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'weekly', label: 'This week' },
            { value: 'season', label: 'Season' },
            { value: 'global', label: 'All time' },
            ...(canFriends ? [{ value: 'friends' as Scope, label: 'Friends' }] : []),
          ]}
        />
        <select value={game} onChange={(e) => setGame(e.target.value)} className="h-10 rounded-xl border-2 border-rule bg-paper-2 px-3 font-semibold" aria-label="Game">
          <option value="all">All games</option>
          {listGameMeta().map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
        {data?.period && <span className="text-sm text-ink-3">{data.period}</span>}
      </div>

      {isLoading ? (
        <Spinner />
      ) : error ? (
        <Empty title="Couldn’t load the leaderboard">{(error as Error).message}</Empty>
      ) : !data?.entries.length ? (
        <Empty title="Nobody on the board yet" action={<Link to="/games" className="font-semibold underline">Play a game</Link>}>
          Registered players show up here after their first game{scope === 'weekly' ? ' this week' : ''}.
        </Empty>
      ) : (
        <>
          <ol className="mb-8 grid grid-cols-3 items-end gap-3 sm:gap-6" aria-label="Top three">
            {[1, 0, 2].map((i) => {
              const e = podium[i];
              if (!e) return <li key={i} />;
              return (
                <li key={e.user.id} className="text-center">
                  <Link to={`/u/${e.user.username}`} className="inline-block">
                    <Avatar avatar={e.user.avatar} size={i === 0 ? 76 : 58} ring={i === 0} />
                  </Link>
                  <p className="mt-2 truncate font-semibold">{e.user.displayName}</p>
                  <div className={clsx('mt-2 rounded-t-2xl bg-ink pt-3 text-paper', i === 0 ? 'h-28' : i === 1 ? 'h-20' : 'h-14')}>
                    <span className="font-hand text-4xl font-bold">{e.rank}</span>
                  </div>
                </li>
              );
            })}
          </ol>
          <table className="w-full text-left">
            <thead>
              <tr className="border-b-2 border-ink/30 text-sm text-ink-3">
                <th className="w-12 py-2 font-semibold">#</th>
                <th className="py-2 font-semibold">Player</th>
                <th className="hidden py-2 text-right font-semibold sm:table-cell">Played</th>
                <th className="py-2 text-right font-semibold">{METRIC[data.metric]}</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e) => (
                <tr key={e.user.id} className={clsx('border-b border-rule', e.user.id === me?.id && 'bg-hi/40')}>
                  <td className="py-2.5 font-hand text-2xl font-bold text-ink-3">{e.rank}</td>
                  <td className="py-2.5">
                    <Link to={`/u/${e.user.username}`} className="flex items-center gap-3">
                      <Avatar avatar={e.user.avatar} size={34} />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{e.user.displayName}</span>
                        <span className="block text-xs text-ink-3">Level {e.user.level}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="hidden py-2.5 text-right sm:table-cell">{e.played}</td>
                  <td className="py-2.5 text-right font-hand text-2xl font-bold">{e.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
