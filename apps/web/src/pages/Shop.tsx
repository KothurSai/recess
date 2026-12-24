import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import {
  COINS,
  DAILY_REWARDS,
  SHOP_ITEMS,
  SLOT_LABELS,
  MASTERY_REWARD_TIER,
  MASTERY_TIERS,
  gearFor,
  gearLook,
  getGame,
  lengthFactor,
  listGameMeta,
  type ItemSlot,
  type Rarity,
  type ShopItem,
  type WalletInfo,
} from '@recess/shared';
import { Avatar, Button, Modal, PlayerName, Spinner } from '@/components/ui';
import { CoinBurst, CoinIcon, CoinPill, CountUp } from '@/components/Coins';
import { Celebration, type CelebrationStyle } from '@/components/Celebration';
import { GameThumb } from '@/components/GameCover';
import { Table } from '@/components/Gear';
import { Die } from '@/games/kit';
import { timeAgo } from '@/lib/queries';
import { useBuy, useClaimDaily, useEquip, useLedger, useWallet } from '@/lib/economy';
import { play } from '@/lib/sound';
import { useMe } from '@/stores/auth';
import { useUi } from '@/stores/ui';

// Game gear leads: it's the biggest shelf.
const SLOTS = ['gear', ...Object.keys(SLOT_LABELS).filter((s) => s !== 'gear')] as ItemSlot[];
const RARITY: Record<Rarity, string> = {
  common: 'bg-paper-3 text-ink-2',
  rare: 'bg-c-blue/15 text-c-blue',
  epic: 'bg-c-purple/15 text-c-purple',
  legendary: 'bg-[#fff1bf] text-[#8a6508]',
};
const REASON_LABEL: Record<string, string> = {
  starting: 'Welcome gift', match: 'Match', 'first-win': 'First win of the day', daily: 'Daily reward', challenge: 'Challenge', achievement: 'Achievement',
  'level-up': 'Level up', purchase: 'Bought', stake: 'Stake', payout: 'Winnings', refund: 'Refund',
};

export default function Shop() {
  const { data: user } = useMe();
  const { data: w, isLoading } = useWallet();
  const [params, setParams] = useSearchParams();
  const game = getGame(params.get('game') ?? '')?.meta.id ?? null;
  const [tab, setTab] = useState<ItemSlot | 'history'>(game ? 'gear' : 'avatar');

  if (!user || user.isGuest)
    return (
      <div className="mx-auto max-w-xl space-y-6 py-6 text-center">
        <Awning />
        <h1 className="poster mb-3 text-5xl sm:text-6xl">The Tuck Shop</h1>
        <p className="text-lg text-ink-2">Earn coins every time you play, then spend them on gear for every game, avatars, frames, dice, card backs and win celebrations.</p>
        <p className="text-ink-2">Coins are for registered players — guest games don’t earn them.</p>
        <Link to="/register"><Button size="lg" variant="highlight">Create a free account — get {COINS.startingBalance} coins</Button></Link>
      </div>
    );
  if (isLoading || !w) return <div className="grid min-h-[40vh] place-items-center"><Spinner /></div>;

  const items = SHOP_ITEMS.filter((i) => i.slot === tab);
  return (
    <div className="space-y-8">
      <div className="overflow-hidden rounded-3xl border-2 border-ink/15 bg-paper-2 shadow-ink">
        <Awning />
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 pb-5 pt-3 sm:px-8">
          <div>
            <h1 className="poster mb-3 text-5xl sm:text-6xl">The Tuck Shop</h1>
            <p className="text-ink-2">Everything here is just for looks — it never changes how a game plays.</p>
          </div>
          <div className="text-right">
            <CoinPill balance={w.balance} className="text-2xl" />
            <p className="mt-1 text-sm text-ink-3">Earned from matches today: {w.earnedToday} / {w.dailyCap}</p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <DailyCalendar w={w} />
        <HowToEarn w={w} />
      </div>

      <div>
        <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-2" role="tablist" aria-label="Shop sections">
          {[...SLOTS, 'history' as const].map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={tab === s}
              onClick={() => setTab(s)}
              className={clsx('shrink-0 rounded-full border-2 px-4 py-1.5 font-semibold transition', tab === s ? 'border-ink bg-ink text-paper' : 'border-rule hover:border-ink/50')}
            >
              {s === 'history' ? 'Coin history' : SLOT_LABELS[s]}
            </button>
          ))}
        </div>
        {tab === 'history' ? (
          <History />
        ) : tab === 'gear' ? (
          <GearShelf w={w} game={game} onGame={(g) => setParams(g ? { game: g } : {}, { replace: true })} />
        ) : (
          <motion.ul key={tab} className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.04 } } }}>
            {tab === 'avatar' && <p className="col-span-full -mt-2 text-sm text-ink-3">The 16 classic avatars are always free in Settings.</p>}
            {items.map((item) => (
              <motion.li key={item.id} variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}>
                <ItemCard item={item} w={w} />
              </motion.li>
            ))}
          </motion.ul>
        )}
      </div>
    </div>
  );
}

/** Striped canteen awning with a scalloped edge. */
function Awning() {
  return (
    <svg viewBox="0 0 600 46" preserveAspectRatio="none" className="block h-10 w-full sm:h-12" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={i * 50} y="0" width="50" height="30" fill={i % 2 ? '#fff6e5' : '#ef6461'} />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <path key={`s${i}`} d={`M${i * 50} 30 q25 26 50 0`} fill={i % 2 ? '#fff6e5' : '#ef6461'} />
      ))}
    </svg>
  );
}

function DailyCalendar({ w }: { w: WalletInfo }) {
  const claim = useClaimDaily();
  const toast = useUi((s) => s.toast);
  const [burst, setBurst] = useState(0);
  const today = w.claimableDay;
  const doneUpTo = today ? today - 1 : ((w.loginStreak - 1) % 7) + 1;
  return (
    <section className="rounded-3xl border-2 border-rule bg-paper-2 p-5" aria-labelledby="daily-h">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="daily-h" className="font-display text-xl font-bold">Daily attendance</h2>
        <p className="text-sm text-ink-2">{w.loginStreak > 0 ? `${w.loginStreak}-day streak — don’t miss a day!` : 'Come back every day for bigger rewards.'}</p>
      </div>
      <ol className="grid grid-cols-7 gap-1.5 sm:gap-3">
        {DAILY_REWARDS.map((amt, i) => {
          const day = i + 1;
          const done = day <= doneUpTo;
          const isToday = today === day;
          return (
            <li
              key={day}
              className={clsx(
                'relative flex flex-col items-center gap-1 rounded-2xl border-2 px-1 py-2 text-center sm:py-3',
                isToday ? 'border-ink bg-hi text-hi-ink' : done ? 'border-good/40 bg-good/10' : 'border-rule',
                day === 7 && !isToday && !done && 'border-dashed border-[#e8c15a]',
              )}
            >
              <span className="text-[11px] font-semibold uppercase opacity-70">Day {day}</span>
              <CoinIcon size={day === 7 ? 30 : 22} />
              <span className="font-display text-sm font-bold sm:text-base">{amt}</span>
              {done && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-good text-[11px] text-white" aria-label="collected">✓</span>}
            </li>
          );
        })}
      </ol>
      <div className="relative mt-4 flex items-center gap-3">
        <span className="relative">
          <Button
            variant="highlight"
            size="lg"
            disabled={!today}
            loading={claim.isPending}
            onClick={async () => {
              try {
                const r = await claim.mutateAsync();
                setBurst((b) => b + 1);
                play('coin');
                toast({ title: `+${r.amount} coins`, body: `Day ${r.day} collected`, tone: 'good' });
              } catch (e) {
                toast({ title: (e as Error).message, tone: 'bad' });
              }
            }}
          >
            {today ? `Collect day ${today}` : 'Collected — see you tomorrow'}
          </Button>
          <CoinBurst trigger={burst} count={14} />
        </span>
        <span className="text-sm text-ink-3">Resets at 05:30 IST (midnight UTC).</span>
      </div>
    </section>
  );
}

function HowToEarn({ w }: { w: WalletInfo }) {
  const featured = getGame(w.featuredGame)?.meta;
  const typical = Math.round((COINS.play + COINS.win) * lengthFactor(5));
  return (
    <section className="rounded-3xl border-2 border-rule bg-paper-2 p-5" aria-labelledby="earn-h">
      <h2 id="earn-h" className="mb-3 font-display text-xl font-bold">How to earn</h2>
      <ul className="space-y-2 text-sm">
        <li className="flex justify-between gap-2"><span>Win a match</span><b>~{typical}</b></li>
        <li className="flex justify-between gap-2"><span>Beat a bot</span><b>~{Math.ceil(typical / 2)}</b></li>
        <li className="flex justify-between gap-2"><span>First win of the day</span><b className={w.firstWinAvailable ? '' : 'text-ink-3 line-through'}>+{COINS.firstWinOfDay}</b></li>
        <li className="flex justify-between gap-2"><span>Daily challenge</span><b>+{COINS.challenge}</b></li>
        <li className="flex justify-between gap-2"><span>Level up</span><b>+{COINS.levelUpPerLevel} × level</b></li>
        <li className="flex justify-between gap-2"><span>Achievements</span><b>50–300</b></li>
        {featured && (
          <li className="rounded-xl bg-hi/50 px-3 py-2 text-hi-ink">
            Today’s featured game: <Link to={`/games/${featured.id}`} className="font-bold underline">{featured.name}</Link> pays <b>double</b>.
          </li>
        )}
      </ul>
      <p className="mt-3 text-xs text-ink-3">Longer games pay more. Matches under {COINS.minMatchSeconds}s don’t pay. Coins can’t be bought or cashed out.</p>
    </section>
  );
}

function Preview({ item }: { item: ShopItem }) {
  const { data: user } = useMe();
  const [play, setPlay] = useState(0);
  switch (item.slot) {
    case 'avatar':
      return <Avatar avatar={item.id} size={76} />;
    case 'frame':
      return <Avatar avatar={user?.avatar ?? 'fox'} size={68} frame={item.id} />;
    case 'nameColour':
      return <PlayerName name={user?.displayName ?? 'Your name'} colour={item.id} className="font-display text-2xl" />;
    case 'dice':
      return <Die value={6} rollKey={item.id} size={70} skin={item.look} />;
    case 'cardBack':
      return <span className={clsx('block h-24 w-[4.5rem] rounded-xl border-2 border-ink/80 shadow-ink', `cardback-${item.look}`)} />;
    case 'gear': {
      const look = gearLook(item.id)!;
      return <Table look={look} className="grid h-24 w-full place-items-center rounded-2xl text-5xl">{look.emblem}</Table>;
    }
    case 'celebration':
      return (
        <>
          <button onClick={() => setPlay((p) => p + 1)} className="grid size-20 place-items-center rounded-full bg-paper-3 text-4xl transition hover:scale-105" aria-label={`Preview ${item.name}`}>
            {{ confetti: '🎊', fireworks: '🎆', emoji: '🥳', chalk: '✍️', crown: '👑' }[item.look] ?? '✨'}
          </button>
          {play > 0 && <Celebration style={item.look as CelebrationStyle} play={play} label={user?.displayName} />}
        </>
      );
  }
}

function ItemCard({ item, w }: { item: ShopItem; w: WalletInfo }) {
  const buy = useBuy();
  const equip = useEquip();
  const toast = useUi((s) => s.toast);
  const { data: user } = useMe();
  const [confirm, setConfirm] = useState(false);
  const [burst, setBurst] = useState(0);
  const owned = w.owned.includes(item.id);
  const equipped = item.slot === 'avatar' ? user?.avatar === item.id : item.slot === 'gear' ? w.equipped.gear?.[item.game!] === item.id : w.equipped[item.slot] === item.id;
  const affordable = w.balance >= item.price;

  const doEquip = async (on: boolean) => {
    try {
      await equip.mutateAsync({ slot: item.slot, itemId: on ? item.id : null, game: item.game });
      play('tap');
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
    }
  };

  return (
    <div className={clsx('relative flex h-full flex-col items-center gap-3 rounded-3xl border-2 bg-paper-2 p-4 text-center transition', equipped ? 'border-good' : 'border-rule hover:-translate-y-1 hover:border-[var(--edge)] hover:shadow-[0_5px_0_var(--edge)]')}>
      <span className={clsx('absolute left-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-bold capitalize', RARITY[item.rarity])}>{item.rarity}</span>
      {equipped && <span className="absolute right-3 top-3 rounded-full bg-good px-2 py-0.5 text-[11px] font-bold text-white">On</span>}
      <div className="mt-5 grid h-24 w-full place-items-center">
        <Preview item={item} />
      </div>
      <div>
        <p className="font-display text-lg font-bold leading-tight">{item.name}</p>
        {item.description && <p className="mt-1 text-sm leading-snug text-ink-2">{item.description}</p>}
      </div>
      <div className="relative mt-auto w-full">
        {owned ? (
          <Button size="sm" variant={equipped ? 'secondary' : 'primary'} className="w-full" loading={equip.isPending} onClick={() => void doEquip(!equipped)} disabled={equipped && item.slot === 'avatar'}>
            {equipped ? (item.slot === 'avatar' ? 'Wearing it' : 'Take off') : 'Use it'}
          </Button>
        ) : item.mastery ? (
          <MasteryLock item={item} w={w} />
        ) : (
          <Button size="sm" variant={affordable ? 'highlight' : 'secondary'} className="w-full" disabled={!affordable} onClick={() => setConfirm(true)}>
            <CoinIcon size={16} /> {item.price}
          </Button>
        )}
        <CoinBurst trigger={burst} />
        {!owned && !item.mastery && !affordable && <p className="mt-1 text-xs text-ink-3">{item.price - w.balance} more to go</p>}
      </div>
      <Modal open={confirm} onClose={() => setConfirm(false)} title={`Buy ${item.name}?`}>
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="grid h-28 place-items-center"><Preview item={item} /></div>
          <p className="text-ink-2">
            <CoinIcon size={16} className="inline align-[-2px]" /> <b>{item.price}</b> coins. You’ll have <b>{w.balance - item.price}</b> left.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirm(false)}>Not now</Button>
            <Button
              variant="highlight"
              loading={buy.isPending}
              onClick={async () => {
                try {
                  const r = await buy.mutateAsync(item.id);
                  setConfirm(false);
                  setBurst((b) => b + 1);
                  play('coin');
                  toast({ title: `${item.name} is yours!`, body: r.achievement ? `Achievement unlocked: ${r.achievement}` : 'Tap “Use it” to show it off.', tone: 'good' });
                } catch (e) {
                  toast({ title: (e as Error).message, tone: 'bad' });
                }
              }}
            >
              Buy it
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/** Mastery items show how close you are instead of a price. */
function MasteryLock({ item, w }: { item: ShopItem; w: WalletInfo }) {
  const goal = MASTERY_TIERS[MASTERY_REWARD_TIER];
  const have = Math.min(w.mastery[item.game!] ?? 0, goal.at);
  return (
    <div className="text-left">
      <div className="h-2.5 overflow-hidden rounded-full bg-rule" role="progressbar" aria-valuenow={have} aria-valuemax={goal.at} aria-label={`Mastery towards ${goal.name}`}>
        <div className="h-full rounded-full bg-ink" style={{ width: `${(have / goal.at) * 100}%` }} />
      </div>
      <p className="mt-1.5 text-center text-xs text-ink-2">
        {have}/{goal.at} to {goal.name}. Earned, not sold.
      </p>
    </div>
  );
}

function GearShelf({ w, game, onGame }: { w: WalletInfo; game: string | null; onGame(id: string | null): void }) {
  const games = listGameMeta();
  const shown = game ? games.filter((g) => g.id === game) : games;
  return (
    <div className="mt-5 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-ink-2">Three items for every game. Your emblem rides on your piece where the game has one, and sits by your name everywhere else.</p>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Game
          <select value={game ?? ''} onChange={(e) => onGame(e.target.value || null)} className="h-11 rounded-xl border-2 border-rule bg-paper-2 px-3 font-semibold">
            <option value="">All games</option>
            {games.slice().sort((a, b) => a.name.localeCompare(b.name)).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
      </div>
      {shown.map((g) => (
        <section key={g.id} aria-labelledby={`gear-${g.id}`}>
          <h2 id={`gear-${g.id}`} className="mb-3 flex items-center gap-3 font-display text-xl font-bold">
            <GameThumb meta={g} className="size-11" />
            <Link to={`/games/${g.id}`} className="hover:underline">{g.name}</Link>
          </h2>
          <ul className="grid gap-4 sm:grid-cols-3">{gearFor(g.id).map((i) => <li key={i.id}><ItemCard item={i} w={w} /></li>)}</ul>
        </section>
      ))}
    </div>
  );
}

function History() {
  const { data, isLoading } = useLedger(true);
  if (isLoading) return <Spinner className="mt-6" />;
  return (
    <ul className="mt-5 divide-y-2 divide-rule rounded-3xl border-2 border-rule bg-paper-2">
      {(data ?? []).map((e) => (
        <li key={e.id} className="flex items-center gap-3 px-4 py-3">
          <span className={clsx('w-16 text-right font-display text-lg font-bold tabular-nums', e.delta > 0 ? 'text-good' : 'text-bad')}>
            {e.delta > 0 ? '+' : ''}
            {e.delta}
          </span>
          <span className="flex-1">
            <span className="font-semibold">{REASON_LABEL[e.reason] ?? e.reason}</span>
            {e.detail && <span className="text-ink-2"> · {e.detail}</span>}
          </span>
          <span className="hidden text-sm text-ink-3 sm:block">{timeAgo(e.at)}</span>
          <span className="w-16 text-right text-sm text-ink-3 tabular-nums">
            <CountUp value={e.balanceAfter} duration={1} />
          </span>
        </li>
      ))}
      {data?.length === 0 && <li className="px-4 py-6 text-ink-3">No coin activity yet.</li>}
    </ul>
  );
}

