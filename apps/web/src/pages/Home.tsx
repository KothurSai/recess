import { AlmostThere, useAlmostThere } from '@/components/AlmostThere';
import { ChallengeModal } from '@/components/Challenge';
import { Sticker } from '@/components/Sticker';
import { PacketMeter } from '@/components/PacketOpener';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { getGame } from '@recess/shared';
import { Avatar, Button, Empty, Modal, Spinner } from '@/components/ui';
import { CoinBurst, CoinIcon, CoinPill } from '@/components/Coins';
import { DAILY_REWARDS } from '@recess/shared';
import { useClaimDaily, useWallet } from '@/lib/economy';
import { play } from '@/lib/sound';
import { GameBanner, GameCover } from '@/components/GameCover';
import { IdCard } from '@/components/IdCard';
import { album, foilFor } from '@/lib/album';
import { CreateRoomModal, JoinRoomModal, QuickPlayModal } from '@/components/PlayActions';
import { RouletteModal } from '@/components/Roulette';
import { timeAgo, useDashboard, useFriends, useGames } from '@/lib/queries';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

const QUICK = ['connect-four', 'hand-cricket', 'ludo'];

export default function Home() {
  const { data: me } = useMe();
  const { data: dash, isLoading } = useDashboard();
  const { data: games } = useGames();
  const [modal, setModal] = useState<'quick' | 'create' | 'join' | 'spin' | null>(null);
  const [createFor, setCreateFor] = useState<string | undefined>();
  const queue = useRoom((s) => s.queue);
  const { data: wallet } = useWallet();
  const [rival, setRival] = useState<{ id: string; displayName: string } | null>(null);
  const near = useAlmostThere({ level: dash?.progress, homework: dash?.challenges.map((c) => ({ ...c, done: c.completed })) });
  if (!me) return null;
  const featured = dash ? getGame(dash.featured)?.meta : undefined;
  const popular = (games?.games ?? []).slice().sort((a, b) => b.plays30d - a.plays30d).slice(0, 4);

  const cards = album(wallet?.mastery ?? {});
  const have = cards.filter((c) => c.owned).length;
  // Three cards still to get, steadiest first: quick games you haven't tried.
  const missing = cards.filter((c) => !c.owned).map((c) => getGame(c.id)!.meta).sort((x, y) => x.avgMinutes - y.avgMinutes).slice(0, 3);
  const start = (id?: string) => { setCreateFor(id); setModal('create'); };

  return (
    <div className="space-y-14">
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_21rem]">
        <div className="space-y-7">
          <section>
            <p className="font-hand text-3xl text-ink-2">{greeting()},</p>
            <h1 className="font-display text-6xl font-extrabold sm:text-7xl">{me.displayName}</h1>
            {me.isGuest && (
              <p className="mt-3 max-w-xl text-ink-2">
                You’re playing as a guest. <Link to="/register" className="font-semibold underline decoration-2 underline-offset-4">Create an account</Link> to keep your cards, streaks and friends, and earn coins for the shop.
              </p>
            )}
          </section>

          {dash?.activeRoom && (
            <Link to={`/r/${dash.activeRoom.code}`} className="press flex items-center justify-between gap-3 rounded-2xl bg-hi px-5 py-4 font-semibold text-hi-ink">
              <span>Continue playing {getGame(dash.activeRoom.gameId)?.meta.name} in room {dash.activeRoom.code}</span>
              <span className="underline decoration-2 underline-offset-4">Rejoin</span>
            </Link>
          )}

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-[1.35fr_1fr_1fr]" aria-label="Play">
            <button onClick={() => setModal('quick')} className="press group relative col-span-2 flex min-h-44 flex-col overflow-hidden rounded-3xl bg-hi p-5 text-left text-hi-ink sm:col-span-1 sm:row-span-2 sm:min-h-72">
              <span className="headline block font-display text-4xl font-extrabold">Quick play</span>
              <span className="mt-1.5 block max-w-[11rem] font-medium sm:max-w-none">{queue ? 'Searching for an opponent…' : 'Get paired with the next free player.'}</span>
              <span aria-hidden className="quick-fan absolute">{QUICK.map((id, i) => <span key={id} className="absolute block w-28 transition-transform duration-300 sm:w-32" style={{ transform: `translateX(${i * 46}px) rotate(${(i - 1) * 11}deg)`, transformOrigin: '50% 120%' }}><GameCover meta={getGame(id)!.meta} still /></span>)}</span>
            </button>
            <ActionTile title="Create a room" body="Pick a game, set the rules, share the code." onClick={() => start()} />
            <ActionTile title="Join a room" body="Got a code from a friend? Pop it in." onClick={() => setModal('join')} />
            <button onClick={() => setModal('spin')} className="press col-span-2 flex items-center justify-between gap-3 rounded-3xl bg-[#7450dd] p-5 text-left text-white">
              <span><span className="block font-display text-2xl font-extrabold">Let us pick for you</span><span className="opacity-90">Can’t agree on a game? Spin for one.</span></span>
              <svg viewBox="0 0 40 40" className="size-12 shrink-0" aria-hidden><rect x="4" y="4" width="32" height="32" rx="8" fill="#fff6e0" stroke="#17204a" strokeWidth="2.5" transform="rotate(12 20 20)" /><g fill="#17204a" transform="rotate(12 20 20)"><circle cx="13" cy="13" r="3" /><circle cx="27" cy="13" r="3" /><circle cx="20" cy="20" r="3" /><circle cx="13" cy="27" r="3" /><circle cx="27" cy="27" r="3" /></g></svg>
            </button>
          </section>
          {!me.isGuest && <div className="grid gap-4 sm:grid-cols-2"><DailyRewardCard /><PacketMeter /></div>}
        </div>
        {dash ? (
          <IdCard share who={{ name: me.displayName, username: me.username, avatar: me.avatar, frame: wallet?.equipped.frame, level: dash.progress.level, into: dash.progress.into, needed: dash.progress.needed, played: dash.progress.gamesPlayed, wins: dash.progress.wins, streak: dash.progress.winStreak, cards: have, total: cards.length }} />
        ) : (
          <div className="panel h-72 animate-pulse" aria-hidden />
        )}
      </div>

      <AlmostThere items={near} />

      {featured && (
        <section aria-labelledby="featured-h">
          <GameBanner meta={featured}>
            <h2 id="featured-h" className="flex flex-wrap items-center gap-2 text-base font-bold text-[var(--on)]">
              Game of the day
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4c2] px-2.5 py-0.5 text-sm font-bold text-[#6b4e05]"><CoinIcon size={15} /> 2× coins today</span>
            </h2>
            <p className="poster mt-3 text-[clamp(2.6rem,6.5vw,5rem)]">{featured.name}</p>
            <p className="mt-3 max-w-sm text-lg font-medium text-[var(--on)]">{featured.tagline}</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="highlight" onClick={() => start(featured.id)}>Start a room</Button>
              <Link to={`/games/${featured.id}`} className="press inline-flex h-11 items-center rounded-xl bg-[#fff6e0] px-5 font-bold text-[#17204a]">How to play</Link>
            </div>
          </GameBanner>
        </section>
      )}

      <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-14">
          <section aria-labelledby="recent-h">
            <h2 id="recent-h" className="mb-5 font-display text-3xl font-extrabold">Recently played</h2>
            {isLoading ? (
              <Spinner />
            ) : dash?.recent.length ? (
              <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
                {dash.recent.slice(0, 4).map((r) => {
                  const m = getGame(r.gameId)?.meta;
                  if (!m) return null;
                  return (
                    <button key={r.gameId} onClick={() => start(r.gameId)} className="text-left">
                      <GameCover meta={m} foil={foilFor(wallet?.mastery[r.gameId])} />
                      <p className="mt-3 text-sm text-ink-2">{r.n} game{r.n > 1 ? 's' : ''}, last {timeAgo(r.last)}</p>
                    </button>
                  );
                })}
              </div>
            ) : (
              <Empty title="No games yet">Your recent games appear here. Try Quick play to jump straight in.</Empty>
            )}
          </section>

          <section aria-labelledby="popular-h">
            <div className="mb-5 flex items-baseline justify-between">
              <h2 id="popular-h" className="font-display text-3xl font-extrabold">Popular this month</h2>
              <Link to="/games" className="font-semibold underline decoration-2 underline-offset-4">All games</Link>
            </div>
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
              {popular.map((g) => (
                <Link key={g.id} to={`/games/${g.id}`} className="block">
                  <GameCover meta={g} />
                  <p className="mt-3 line-clamp-2 text-sm text-ink-2">{g.plays30d ? `${g.plays30d} games this month` : g.tagline}</p>
                </Link>
              ))}
            </div>
          </section>

          {!me.isGuest && missing.length > 0 && (
            <section aria-labelledby="album-h" className="panel grid items-center gap-6 p-6 sm:grid-cols-[1fr_auto]">
              <div>
                <h2 id="album-h" className="font-display text-3xl font-extrabold">{have ? `${cards.length - have} cards to go` : 'Start your card album'}</h2>
                <p className="mt-2 max-w-sm text-ink-2">Finish any game once and its card is yours. These three are quick to get.</p>
                <Link to="/album" className="press mt-4 inline-flex h-11 items-center rounded-xl bg-paper-2 px-5 font-bold">Open the album</Link>
              </div>
              <div className="flex justify-center">{missing.map((g, i) => <Link key={g.id} to={`/games/${g.id}`} aria-label={g.name} className="-mx-1.5 block w-24 sm:w-28"><GameCover meta={g} tilt={(i - 1) * 6} /></Link>)}</div>
            </section>
          )}
        </div>

        <aside className="space-y-10">
          {dash && (
            <section aria-labelledby="ch-h">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 id="ch-h" className="font-display text-2xl font-extrabold">Today’s homework</h2>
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

          {!me.isGuest && <FriendStreaks onPick={setRival} />}
          {!me.isGuest && <FriendsOnline />}
        </aside>
      </div>

      <ChallengeModal friend={rival} onClose={() => setRival(null)} />
      <QuickPlayModal open={modal === 'quick'} onClose={() => setModal(null)} />
      <CreateRoomModal open={modal === 'create'} onClose={() => setModal(null)} initial={createFor} key={createFor ?? 'none'} />
      <RouletteModal open={modal === 'spin'} onClose={() => setModal(null)} />
      <JoinRoomModal open={modal === 'join'} onClose={() => setModal(null)} />
    </div>
  );
}

function ActionTile({ title, body, onClick }: { title: string; body: string; onClick(): void }) {
  return (
    <button onClick={onClick} className="press flex flex-col rounded-3xl bg-paper-2 p-5 text-left">
      <span className="headline block font-display text-2xl font-extrabold sm:text-3xl">{title}</span>
      <span className="mt-1.5 block text-ink-2">{body}</span>
    </button>
  );
}

/** Friends you've played with day after day, with a nudge to keep it going. */
function FriendStreaks({ onPick }: { onPick(f: { id: string; displayName: string }): void }) {
  const { data: friends } = useFriends();
  const list = (friends ?? []).filter((f) => f.streak).sort((a, b) => b.streak! - a.streak!).slice(0, 4);
  if (!list.length) return null;
  return (
    <section aria-labelledby="fs-h">
      <h2 id="fs-h" className="mb-1 font-display text-2xl font-extrabold">Friend streaks</h2>
      <p className="mb-3 text-sm text-ink-2">Days in a row you’ve played together.</p>
      <ul className="space-y-2.5">
        {list.map((f) => (
          <li key={f.id} className="flex items-center gap-3">
            <Avatar avatar={f.avatar} size={40} online={f.online} />
            <span className="min-w-0 flex-1 truncate font-semibold">{f.displayName}</span>
            <span className="inline-flex items-center gap-0.5 font-display text-xl font-extrabold"><Sticker e="🔥" size={30} />{f.streak}</span>
            <Button size="sm" variant="secondary" onClick={() => onPick(f)}>Play</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function FriendsOnline() {
  const { data: friends } = useFriends();
  const online = (friends ?? []).filter((f) => f.online);
  return (
    <section aria-labelledby="fo-h">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="fo-h" className="font-display text-2xl font-extrabold">Friends online</h2>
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
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-[#d9a92f] bg-[#fffaf0] p-5 text-[#3b2c05] dark:bg-[#3a3418] dark:text-[#fff4c2]" aria-label="Coins">
        <div className="flex items-center gap-4">
          <CoinPill balance={w.balance} className="text-xl" />
          <p className="text-sm">
            {w.sickNote === 'covering' && <b>Sick note accepted: your streak is safe. </b>}
            {day ? <>Day {day} reward waiting: <b>{DAILY_REWARDS[day - 1]} coins</b>.</> : w.loginStreak ? <>{w.loginStreak}-day streak. {w.sickNote === 'ready' ? 'Miss a day and a sick note covers it.' : 'See you tomorrow!'}</> : 'Play to earn coins.'}
            {w.firstWinAvailable && <> First win today pays <b>+50</b>.</>}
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
