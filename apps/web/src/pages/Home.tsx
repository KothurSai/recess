import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { getGame } from '@recess/shared';
import { Avatar, Button, Empty, Modal, Spinner } from '@/components/ui';
import { CoinBurst, CoinIcon, CoinPill } from '@/components/Coins';
import { DAILY_REWARDS } from '@recess/shared';
import { useClaimDaily, useWallet } from '@/lib/economy';
import { play } from '@/lib/sound';
import { GameCover } from '@/components/GameCover';
import { CreateRoomModal, JoinRoomModal, QuickPlayModal } from '@/components/PlayActions';
import { RouletteModal } from '@/components/Roulette';
import { timeAgo, useDashboard, useFriends, useGames } from '@/lib/queries';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export default function Home() {
  const { data: me } = useMe();
  const { data: dash, isLoading } = useDashboard();
  const { data: games } = useGames();
  const [modal, setModal] = useState<'quick' | 'create' | 'join' | 'spin' | null>(null);
  const [createFor, setCreateFor] = useState<string | undefined>();
  const queue = useRoom((s) => s.queue);
  if (!me) return null;
  const featured = dash ? getGame(dash.featured)?.meta : undefined;
  const popular = (games?.games ?? []).slice().sort((a, b) => b.plays30d - a.plays30d).slice(0, 4);

  return (
    <div className="space-y-12">
      <section>
        <p className="font-hand text-3xl text-ink-2">{greeting()},</p>
        <h1 className="font-display text-5xl font-extrabold sm:text-6xl">{me.displayName}</h1>
        {me.isGuest && (
          <p className="mt-3 max-w-xl text-ink-2">
            You’re playing as a guest. <Link to="/register" className="font-semibold underline decoration-2 underline-offset-4">Create an account</Link> to keep XP, streaks and friends — and earn coins for the shop.
          </p>
        )}
      </section>

      {!me.isGuest && <DailyRewardCard />}

      {dash?.activeRoom && (
        <Link to={`/r/${dash.activeRoom.code}`} className="flex items-center justify-between gap-3 rounded-2xl bg-hi px-5 py-4 font-semibold text-hi-ink shadow-ink">
          <span>Continue playing {getGame(dash.activeRoom.gameId)?.meta.name} in room {dash.activeRoom.code}</span>
          <span className="underline decoration-2 underline-offset-4">Rejoin</span>
        </Link>
      )}

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Play">
        <ActionTile title="Quick play" body={queue ? 'Searching for an opponent…' : 'Get paired with the next free player.'} onClick={() => setModal('quick')} primary />
        <ActionTile title="Create a room" body="Pick a game, set the rules, share the code." onClick={() => { setCreateFor(undefined); setModal('create'); }} />
        <ActionTile title="Join a room" body="Got a code from a friend? Pop it in." onClick={() => setModal('join')} />
        <p className="sm:col-span-3">
          Can’t agree on a game? <button onClick={() => setModal('spin')} className="font-semibold underline decoration-2 underline-offset-4">Let us pick for you</button>
        </p>
      </section>

      <div className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-12">
          {featured && (
            <section aria-labelledby="featured-h" className="grid items-center gap-6 rounded-3xl border-2 border-ink/15 bg-paper-2 p-5 sm:grid-cols-[12rem_1fr] sm:p-6">
              <GameCover meta={featured} tilt={-2} />
              <div>
                <h2 id="featured-h" className="flex items-center gap-2 font-display text-sm font-semibold text-ink-3">
                  Game of the day
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4c2] px-2 py-0.5 text-xs font-bold text-[#6b4e05] ring-1 ring-[#e8c15a]"><CoinIcon size={14} /> 2× coins today</span>
                </h2>
                <p className="font-display text-3xl font-extrabold">{featured.name}</p>
                <p className="mt-2 text-lg text-ink-2">{featured.tagline}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="highlight" onClick={() => { setCreateFor(featured.id); setModal('create'); }}>Start a room</Button>
                  <Link to={`/games/${featured.id}`} className="inline-flex h-11 items-center rounded-xl px-4 font-semibold hover:bg-ink/5">How to play</Link>
                </div>
              </div>
            </section>
          )}

          <section aria-labelledby="recent-h">
            <h2 id="recent-h" className="mb-4 font-display text-2xl font-bold">Recently played</h2>
            {isLoading ? (
              <Spinner />
            ) : dash?.recent.length ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                {dash.recent.map((r) => {
                  const m = getGame(r.gameId)?.meta;
                  if (!m) return null;
                  return (
                    <button key={r.gameId} onClick={() => { setCreateFor(r.gameId); setModal('create'); }} className="text-left">
                      <GameCover meta={m} compact />
                      <p className="mt-2 text-sm text-ink-2">
                        {r.n} game{r.n > 1 ? 's' : ''}, last {timeAgo(r.last)}
                      </p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <Empty title="No games yet">Your recent games appear here. Try Quick play to jump straight in.</Empty>
            )}
          </section>

          <section aria-labelledby="popular-h">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 id="popular-h" className="font-display text-2xl font-bold">Popular this month</h2>
              <Link to="/games" className="text-sm font-semibold underline decoration-2 underline-offset-4">All games</Link>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {popular.map((g, i) => (
                <Link key={g.id} to={`/games/${g.id}`}>
                  <GameCover meta={g} tilt={i % 2 ? 1 : -1} compact />
                  <p className="mt-2 line-clamp-2 text-sm text-ink-2">{g.plays30d ? `${g.plays30d} games played this month` : g.tagline}</p>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-8">
          {dash && (
            <section aria-labelledby="progress-h" className="rounded-3xl bg-ink p-5 text-paper">
              <h2 id="progress-h" className="sr-only">Your progress</h2>
              <div className="flex items-baseline justify-between">
                <p className="font-display text-2xl font-extrabold">Level {dash.progress.level}</p>
                <p className="text-sm opacity-80">{dash.progress.into} / {dash.progress.needed} XP</p>
              </div>
              <div className="mt-2 h-3 overflow-hidden rounded-full bg-paper/20" role="progressbar" aria-valuenow={dash.progress.into} aria-valuemax={dash.progress.needed} aria-label="XP to next level">
                <div className="h-full rounded-full bg-hi" style={{ width: `${(dash.progress.into / dash.progress.needed) * 100}%` }} />
              </div>
              <div className="mt-4 grid grid-cols-3 text-center">
                <Mini n={dash.progress.gamesPlayed} l="played" />
                <Mini n={dash.progress.wins} l="won" />
                <Mini n={dash.progress.winStreak} l="streak" />
              </div>
            </section>
          )}

          {dash && (
            <section aria-labelledby="ch-h">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 id="ch-h" className="font-display text-xl font-bold">Today’s homework</h2>
                <span className="text-xs text-ink-3">resets in {Math.max(1, Math.round(dash.challengesResetInMs / 3600_000))}h</span>
              </div>
              {me.isGuest && <p className="mb-3 text-sm text-ink-3">Challenges count for registered players only.</p>}
              <ul className="space-y-3">
                {dash.challenges.map((c) => (
                  <li key={c.id} className={clsx('rounded-2xl border-2 p-3', c.completed ? 'border-good/50 bg-good/10' : 'border-rule bg-paper-2')}>
                    <div className="flex items-start justify-between gap-2">
                      <p className={clsx('font-semibold', c.completed && 'line-through decoration-good decoration-2')}>{c.title}</p>
                      <span className="shrink-0 text-sm font-bold text-ink-2">+{c.xp} XP</span>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule">
                        <div className={clsx('h-full rounded-full', c.completed ? 'bg-good' : 'bg-ink')} style={{ width: `${(c.progress / c.target) * 100}%` }} />
                      </div>
                      <span className="font-hand text-xl font-bold">{c.progress}/{c.target}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!me.isGuest && <FriendsOnline />}
        </aside>
      </div>

      <QuickPlayModal open={modal === 'quick'} onClose={() => setModal(null)} />
      <CreateRoomModal open={modal === 'create'} onClose={() => setModal(null)} initial={createFor} key={createFor ?? 'none'} />
      <RouletteModal open={modal === 'spin'} onClose={() => setModal(null)} />
      <JoinRoomModal open={modal === 'join'} onClose={() => setModal(null)} />
    </div>
  );
}

const Mini = ({ n, l }: { n: number; l: string }) => (
  <p>
    <span className="block font-hand text-4xl font-bold leading-none text-hi">{n}</span>
    <span className="text-xs opacity-80">{l}</span>
  </p>
);

function ActionTile({ title, body, onClick, primary }: { title: string; body: string; onClick(): void; primary?: boolean }) {
  return (
    <button onClick={onClick} className={clsx('rounded-3xl p-5 text-left shadow-ink transition hover:-translate-y-0.5', primary ? 'bg-hi text-hi-ink' : 'border-2 border-ink/15 bg-paper-2')}>
      <p className="font-display text-2xl font-extrabold">{title}</p>
      <p className="mt-1 opacity-80">{body}</p>
    </button>
  );
}

function FriendsOnline() {
  const { data: friends } = useFriends();
  const online = (friends ?? []).filter((f) => f.online);
  return (
    <section aria-labelledby="fo-h">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="fo-h" className="font-display text-xl font-bold">Friends online</h2>
        <Link to="/friends" className="text-sm font-semibold underline decoration-2 underline-offset-4">Manage</Link>
      </div>
      {!friends ? (
        <Spinner />
      ) : online.length === 0 ? (
        <p className="text-sm text-ink-2">{friends.length ? 'None of your friends are online right now.' : 'Add friends to see when they’re around.'}</p>
      ) : (
        <ul className="space-y-2">
          {online.map((f) => (
            <li key={f.id} className="flex items-center gap-3">
              <Avatar avatar={f.avatar} size={34} online />
              <Link to={`/u/${f.username}`} className="flex-1 truncate font-semibold">{f.displayName}</Link>
              {f.roomCode && <Link to={`/r/${f.roomCode}`} className="text-sm font-semibold underline">Join</Link>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Today's login reward: a card on Home plus a one-time pop-up per day. */
function DailyRewardCard() {
  const { data: w } = useWallet();
  const claim = useClaimDaily();
  const [open, setOpen] = useState(false);
  const [burst, setBurst] = useState(0);
  const [got, setGot] = useState<number | null>(null);
  const day = w?.claimableDay ?? null;
  useEffect(() => {
    if (!day) return;
    const key = `recess:daily-popup:${new Date().toISOString().slice(0, 10)}`;
    try {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, '1');
        setOpen(true);
      }
    } catch {
      /* storage unavailable: just show the card */
    }
  }, [day]);
  if (!w) return null;
  const collect = async () => {
    try {
      const r = await claim.mutateAsync();
      setGot(r.amount);
      setBurst((b) => b + 1);
      play('coin');
    } catch {
      setOpen(false);
    }
  };
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[#fffaf0] p-5 text-[#3b2c05] ring-2 ring-[#e8c15a] dark:bg-[#3a3418] dark:text-[#fff4c2]" aria-label="Coins">
        <div className="flex items-center gap-4">
          <CoinPill balance={w.balance} className="text-xl" />
          <p className="text-sm">
            {day ? <>Day {day} reward waiting: <b>{DAILY_REWARDS[day - 1]} coins</b></> : w.loginStreak ? <>{w.loginStreak}-day streak. Come back tomorrow!</> : 'Play to earn coins.'}
            {w.firstWinAvailable && <> · First win today pays <b>+50</b></>}
          </p>
        </div>
        <div className="flex gap-2">
          {day && <Button variant="highlight" onClick={() => setOpen(true)}>Collect</Button>}
          <Link to="/shop" className="inline-flex h-11 items-center rounded-xl px-4 font-semibold hover:bg-black/5">Tuck shop</Link>
        </div>
      </section>
      <Modal open={open} onClose={() => setOpen(false)} title={got ? 'Coins collected!' : 'Your daily reward'}>
        <div className="flex flex-col items-center gap-5 text-center">
          <ol className="grid grid-cols-7 gap-1.5">
            {DAILY_REWARDS.map((amt, i) => (
              <li key={i} className={clsx('flex flex-col items-center rounded-xl border-2 px-1 py-1.5 text-xs font-bold', i + 1 === day ? 'border-ink bg-hi text-hi-ink' : day && i + 1 < day ? 'border-good/40 bg-good/10' : 'border-rule')}>
                <CoinIcon size={i === 6 ? 22 : 16} />
                {amt}
              </li>
            ))}
          </ol>
          <span className="relative grid size-28 place-items-center">
            <CoinIcon size={96} className={clsx(!got && 'animate-bounce')} />
            <CoinBurst trigger={burst} count={16} />
          </span>
          {got ? (
            <p className="font-display text-3xl font-extrabold">+{got} coins</p>
          ) : (
            <p className="text-ink-2">Day {day} of your streak. Miss a day and it starts again.</p>
          )}
          {got ? (
            <Button onClick={() => setOpen(false)}>Let’s play</Button>
          ) : (
            <Button size="lg" variant="highlight" loading={claim.isPending} onClick={() => void collect()}>
              Collect {day ? DAILY_REWARDS[day - 1] : ''} coins
            </Button>
          )}
        </div>
      </Modal>
    </>
  );
}
