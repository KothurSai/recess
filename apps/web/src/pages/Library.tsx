import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { CATEGORY_LABELS, type GameCategory } from '@recess/shared';
import { Input, PageHeader, Segmented } from '@/components/ui';
import { motion } from 'framer-motion';
import { useWallet } from '@/lib/economy';
import { CoinIcon } from '@/components/Coins';
import { GameCover } from '@/components/GameCover';
import { Doodle } from '@/components/Doodle';
import { useGames } from '@/lib/queries';

const FAV_KEY = 'recess-favorites';
const readFavs = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
};

type Sort = 'popular' | 'name' | 'quick';

export default function Library() {
  const { data } = useGames();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<GameCategory | 'all' | 'favorites'>('all');
  const [sort, setSort] = useState<Sort>('popular');
  const [players, setPlayers] = useState<number | 0>(0);
  const [favs, setFavs] = useState<string[]>(readFavs);
  const toggleFav = (id: string) => {
    const next = favs.includes(id) ? favs.filter((f) => f !== id) : [...favs, id];
    setFavs(next);
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
  };

  const games = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.games ?? [])
      .filter((g) => (cat === 'all' ? true : cat === 'favorites' ? favs.includes(g.id) : g.category === cat))
      .filter((g) => !players || (g.minPlayers <= players && g.maxPlayers >= players))
      .filter((g) => !term || `${g.name} ${g.tagline}`.toLowerCase().includes(term))
      .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'quick' ? a.avgMinutes - b.avgMinutes : b.plays30d - a.plays30d));
  }, [data, q, cat, sort, players, favs]);

  const featured = useWallet().data?.featuredGame;
  const roadmap = (data?.roadmap ?? []).filter((g) => !q || g.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader title="Games" sub={`All ${data?.games.length ?? 31} games are fully playable online with friends.`} />
      <div className="mb-8 space-y-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search games" aria-label="Search games" className="max-w-md" type="search" />
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Category"
            value={cat}
            onChange={setCat}
            options={[{ value: 'all', label: 'All' }, ...(Object.keys(CATEGORY_LABELS) as GameCategory[]).map((c) => ({ value: c, label: CATEGORY_LABELS[c] })), { value: 'favorites', label: '★ Favourites' }]}
          />
          <Segmented label="Players" value={players} onChange={setPlayers} options={[{ value: 0, label: 'Any size' }, { value: 2, label: '2' }, { value: 4, label: '4' }, { value: 8, label: '8+' }]} />
          <label className="ml-auto flex items-center gap-2 text-sm font-semibold text-ink-2">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-9 rounded-lg border-2 border-rule bg-paper-2 px-2">
              <option value="popular">Most played</option>
              <option value="quick">Quickest</option>
              <option value="name">A–Z</option>
            </select>
          </label>
        </div>
      </div>

      {games.length === 0 ? (
        <p className="text-lg text-ink-2">{cat === 'favorites' ? 'Tap the star on a game to keep it here.' : 'No games match that. Try a different search.'}</p>
      ) : (
        <motion.ul key={`${cat}-${players}-${sort}`} initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.035 } } }} className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
          {games.map((g, i) => (
            <motion.li key={g.id} className="relative" variants={{ hidden: { opacity: 0, y: 18, rotate: -2 }, show: { opacity: 1, y: 0, rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 22 } } }}>
              <Link to={`/games/${g.id}`} aria-label={`${g.name} details`}>
                <GameCover meta={g} tilt={[-1.5, 1, -0.5, 1.5][i % 4]} badge={g.id === featured ? <FeaturedBadge /> : undefined} />
              </Link>
              <button
                onClick={() => toggleFav(g.id)}
                aria-pressed={favs.includes(g.id)}
                aria-label={favs.includes(g.id) ? `Remove ${g.name} from favourites` : `Add ${g.name} to favourites`}
                className={clsx('absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-white/90 text-lg shadow', favs.includes(g.id) ? 'text-[#e0a400]' : 'text-[#7d87ab]')}
              >
                {favs.includes(g.id) ? '★' : '☆'}
              </button>
              <div className="mt-3 space-y-1">
                <p className="text-sm text-ink-2">{g.tagline}</p>
                <p className="flex flex-wrap gap-1.5 text-xs font-semibold">
                  <Tag>{g.maxPlayers > 2 ? 'Group' : '1 v 1'}</Tag>
                  <Tag>~{g.avgMinutes} min</Tag>
                  <Tag>{g.difficulty}</Tag>
                  {g.plays30d > 0 && <Tag>{g.plays30d} plays</Tag>}
                </p>
              </div>
            </motion.li>
          ))}
        </motion.ul>
      )}

      {roadmap.length > 0 && cat !== 'favorites' && (
        <section className="mt-16" aria-labelledby="soon-h">
          <h2 id="soon-h" className="font-display text-3xl font-extrabold">Coming soon</h2>
          <p className="mt-1 text-ink-2">On the roadmap. They’ll show up above once they’re fully playable.</p>
          <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {roadmap.map((g) => (
              <li key={g.id} className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-rule p-3">
                <span className="size-10 shrink-0 text-ink-3"><Doodle gameId={g.id} /></span>
                <div className="min-w-0">
                  <p className="font-semibold">{g.name}</p>
                  <p className="truncate text-sm text-ink-3">{g.tagline}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const Tag = ({ children }: { children: React.ReactNode }) => <span className="rounded-full bg-paper-3 px-2 py-0.5 capitalize text-ink-2">{children}</span>;

const FeaturedBadge = () => (
  <span className="mr-9 inline-flex items-center gap-1 rounded-full bg-[#fff4c2] px-2 py-1 text-xs font-bold text-[#6b4e05] shadow ring-1 ring-[#e8c15a]">
    <CoinIcon size={14} /> 2× today
  </span>
);
