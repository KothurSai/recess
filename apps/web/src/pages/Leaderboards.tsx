import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { spring } from '@/lib/motion';
import { listGameMeta } from '@recess/shared';
import { Avatar, Empty, PageHeader, Segmented, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useMe } from '@/stores/auth';

type Scope = 'global' | 'weekly' | 'season' | 'friends';
interface Entry { rank: number; user: { id: string; username: string; displayName: string; avatar: string; level: number; isGuest: boolean }; value: number; wins: number; played: number }
interface Board { scope: Scope; metric: 'xp' | 'wins' | 'points'; period: string | null; entries: Entry[] }

const METRIC: Record<Board['metric'], string> = { xp: 'XP', wins: 'Wins', points: 'Points' };

export default function Leaderboards() {
  const { data: me } = useMe();
  const [scope, setScope] = useState<Scope>('global');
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
      <PageHeader title="Leaderboards" sub={scope === 'weekly' ? 'Games against people: 3 points for a win, 1 for a draw. Resets every Monday.' : scope === 'season' ? 'This season runs for the quarter. Same points as weekly.' : 'Everyone who has played, ranked by XP. Pick a game to rank by wins against people.'} />
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <Segmented
          label="Leaderboard"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'global', label: 'All time' },
            { value: 'weekly', label: 'This week' },
            { value: 'season', label: 'Season' },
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
          Players show up here after their first game against someone{scope === 'weekly' ? ' this week' : ''}.
        </Empty>
      ) : (
        <>
          <ol className="mx-auto mb-10 grid max-w-2xl grid-cols-3 items-end gap-2 border-b-4 border-[var(--edge)] sm:gap-4" aria-label="Top three">
            {[1, 0, 2].map((i) => {
              const e = podium[i];
              if (!e) return <li key={i} />;
              return (
                <li key={e.user.id} className="text-center">
                  <Link to={`/u/${e.user.username}`} className="inline-block">
                    <Avatar avatar={e.user.avatar} size={i === 0 ? 84 : 62} />
                  </Link>
                  <p className="name mt-2 font-bold">{e.user.displayName}</p>
                  <p className="name text-xs text-ink-3">{e.user.isGuest ? 'Guest' : `@${e.user.username}`}</p>
                  <p className="text-sm text-ink-2">{e.value} {METRIC[data.metric]?.toLowerCase()}</p>
                  <motion.div initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ ...spring.settle, delay: [0.25, 0.12, 0][i] }} className={clsx('mt-3 grid origin-bottom place-items-center rounded-t-2xl border-2 border-b-0 border-[var(--edge)]', i === 0 ? 'h-40 bg-[#f6c343]' : i === 1 ? 'h-28 bg-[#c9d3e4]' : 'h-20 bg-[#dd9560]')}>
                    <span className={clsx('poster', i === 0 ? 'text-7xl' : 'text-5xl')}>{e.rank}</span>
                  </motion.div>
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
                <tr key={e.user.id} className={clsx('border-b border-rule', e.user.id === me?.id && 'bg-hi/40 dark:bg-hi/15')}>
                  <td className="py-2.5 font-hand text-2xl font-bold text-ink-3">{e.rank}</td>
                  <td className="py-2.5">
                    <Link to={`/u/${e.user.username}`} className="flex items-center gap-3">
                      <Avatar avatar={e.user.avatar} size={34} />
                      <span className="min-w-0">
                        <span className="name block font-semibold">{e.user.displayName}</span>
                        <span className="block text-xs text-ink-3">{e.user.isGuest ? 'Guest' : `@${e.user.username}`}, level {e.user.level}</span>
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
