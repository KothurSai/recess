import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import {
  COINS,
  DAILY_REWARDS,
  MASTERY_REWARD_TIER,
  MASTERY_TIERS,
  SHOP_ITEMS,
  SLOT_LABELS,
  gearFor,
  gearLook,
  getGame,
  lengthFactor,
  listGameMeta,
  priceToday,
  shopItem,
  type Cosmetics,
  type ItemSlot,
  type Rarity,
  type ShopItem,
  type WalletInfo,
} from '@recess/shared';
import { Button, Modal, PlayerName, Avatar, Spinner } from '@/components/ui';
import { CoinBurst, CoinIcon, CoinPill, CountUp } from '@/components/Coins';
import { Celebration, type CelebrationStyle } from '@/components/Celebration';
import { PacketArt } from '@/components/Chakri';
import { GameThumb } from '@/components/GameCover';
import { GearBanner, lookOf } from '@/components/Gear';
import { ItemArt, MiniBoard } from '@/components/ItemArt';
import { Burst } from '@/components/MoveEffects';
import { SavingFor } from '@/components/SavingFor';
import { Sticker } from '@/components/Sticker';
import { timeAgo } from '@/lib/queries';
import { useBuy, useClaimDaily, useEquip, useLedger, useWallet } from '@/lib/economy';
import { setGoal, useGoal } from '@/lib/goal';
import { spring } from '@/lib/motion';
import { play, setSoundPack, tryPack } from '@/lib/sound';
import { useMe } from '@/stores/auth';
import { useUi } from '@/stores/ui';

/** Things you see in every game come first. */
const SLOTS: ItemSlot[] = ['table', 'effect', 'plate', 'avatar', 'gear', 'celebration', 'sound', 'frame', 'nameColour', 'dice', 'cardBack'];
const SLOT_ICON: Record<ItemSlot, string> = { table: '🎯', effect: '💥', plate: '🎟️', avatar: '🪁', gear: '🎒', celebration: '🎆', sound: '🎵', frame: '⭐', nameColour: '🖍️', dice: '🎲', cardBack: '🃏' };
/** Where each kind of item shows up, in plain words. */
const WHERE: Record<ItemSlot, string> = {
  table: 'The whole game area changes, in all 32 games. Only you see your table.',
  effect: 'Plays every time you make a move. Everyone at the table sees it.',
  plate: 'Behind your name at every table, in the lobby and in the versus intro.',
  avatar: 'Your character everywhere. The 20 classics are free in Settings.',
  gear: 'Three pieces for each game: your marks, tokens and strikers wear the emblem, and a banner hangs over your table.',
  celebration: 'Goes off after the game’s own celebration when you win. The whole room gets it.',
  sound: 'Changes how your moves, turns and wins sound, on your device.',
  frame: 'A ring around your avatar, everywhere it appears.',
  nameColour: 'Your name at the table, in chat and on the ranks.',
  dice: 'Rolls in Ludo and Snake and Ladder, for the whole table.',
  cardBack: 'On your face-down cards in Memory Cards.',
};
const RARE: Record<Rarity, { ink: string; bg: string; ray: string }> = {
  common: { ink: '#4a5683', bg: '#dfe7f7', ray: '#cfdaf0' },
  rare: { ink: '#1a3799', bg: '#a8c4ff', ray: '#8fb1fb' },
  epic: { ink: '#4528a0', bg: '#c9b6ff', ray: '#b69dfb' },
  legendary: { ink: '#7a5204', bg: '#ffd84d', ray: '#ffc92b' },
};
const REASON_LABEL: Record<string, string> = {
  starting: 'Welcome gift', match: 'Match', 'first-win': 'First win of the day', daily: 'Daily reward', challenge: 'Challenge', achievement: 'Badge',
  'level-up': 'Level up', purchase: 'Bought', stake: 'Stake', payout: 'Winnings', refund: 'Refund', chakri: 'Chakri packet',
};

export default function Shop() {
  const { data: user } = useMe();
  const { data: w, isLoading } = useWallet();
  const [params, setParams] = useSearchParams();
  const game = getGame(params.get('game') ?? '')?.meta.id ?? null;
  const asked = params.get('tab') as ItemSlot | 'history' | null;
  const tab: ItemSlot | 'history' = game ? 'gear' : asked && (asked === 'history' || SLOTS.includes(asked as ItemSlot)) ? asked : 'table';
  const [trying, setTrying] = useState<ShopItem | null>(null);
  const shelf = useRef<HTMLDivElement>(null);

  if (!user || user.isGuest)
    return (
      <div className="mx-auto max-w-2xl space-y-6 py-6 text-center">
        <Awning />
        <h1 className="poster mb-3 text-5xl sm:text-6xl">The Tuck Shop</h1>
        <div className="flex flex-wrap justify-center gap-4">{['table-arcade', 'avatar-cobra', 'effect-pow', 'avatar-rocket'].map((id) => <span key={id} className="grid size-32 place-items-center">{<ItemArt item={shopItem(id)!} />}</span>)}</div>
        <p className="text-lg text-ink-2">Earn coins every time you play. Spend them on tables that change every game, effects on every move, characters, name plates and gear.</p>
        <p className="text-ink-2">Coins are for registered players: guest games don’t earn them.</p>
        <Link to="/register"><Button size="lg" variant="highlight">Create a free account, get {COINS.startingBalance} coins</Button></Link>
      </div>
    );
  if (isLoading || !w) return <div className="grid min-h-[40vh] place-items-center"><Spinner /></div>;

  const go = (t: ItemSlot | 'history') => { setTrying(null); setParams({ tab: t }, { replace: true }); };
  const items = SHOP_ITEMS.filter((i) => i.slot === tab && !(i.slot === 'avatar' && i.mastery));
  return (
    <div className="space-y-10">
      <div className="panel overflow-hidden !p-0">
        <Awning />
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 pb-5 pt-3 sm:px-8">
          <div>
            <h1 className="poster mb-3 text-5xl sm:text-7xl">The Tuck Shop</h1>
            <p className="text-ink-2">Coins come only from playing. Nothing here changes who wins.</p>
          </div>
          <div className="text-right">
            <CoinPill balance={w.balance} className="text-3xl" />
            <p className="mt-1 text-sm text-ink-3">From matches today: {w.earnedToday} of {w.dailyCap}</p>
          </div>
        </div>
      </div>

      <TodaysPicks w={w} onTry={(i) => { setTrying(i); }} />

      <div ref={shelf} className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 max-xl:order-2">
          <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-3 sm:flex-wrap" role="tablist" aria-label="Shop sections">
            {[...SLOTS, 'history' as const].map((s) => (
              <button key={s} role="tab" aria-selected={tab === s} onClick={() => go(s)} className={clsx('flex shrink-0 items-center gap-2 rounded-2xl border-2 py-1.5 pl-2 pr-4 font-bold transition', tab === s ? 'border-[var(--edge)] bg-hi text-hi-ink shadow-[0_3px_0_var(--edge)]' : 'border-rule bg-paper-2 text-ink-2 hover:border-[var(--edge)] hover:text-ink')}>
                <Sticker e={s === 'history' ? '🪙' : SLOT_ICON[s]} size={30} />
                {s === 'history' ? 'Coin history' : SLOT_LABELS[s]}
              </button>
            ))}
          </div>
          {tab !== 'history' && <p className="mb-5 mt-1 max-w-2xl text-ink-2">{WHERE[tab]}</p>}
          {tab === 'history' ? (
            <History />
          ) : tab === 'gear' ? (
            <GearShelf w={w} game={game} trying={trying} onTry={setTrying} onGame={(g) => setParams(g ? { game: g } : { tab: 'gear' }, { replace: true })} />
          ) : (
            <motion.ul key={tab} className="grid grid-cols-2 gap-4 sm:grid-cols-3" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.035 } } }}>
              {items.map((item) => (
                <motion.li key={item.id} variants={{ hidden: { opacity: 0, y: 16, scale: 0.94 }, show: { opacity: 1, y: 0, scale: 1, transition: spring.settle } }}>
                  <ItemCard item={item} w={w} trying={trying?.id === item.id} onTry={setTrying} />
                </motion.li>
              ))}
            </motion.ul>
          )}
          {tab === 'avatar' && <Medallions w={w} />}
        </div>
        <FittingRoom w={w} trying={trying} game={game} onClear={() => setTrying(null)} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <DailyCalendar w={w} />
        <HowToEarn w={w} />
      </div>
    </div>
  );
}

/** Time until midnight UTC, when the picks and the daily reward change for everyone. */
function useUntilMidnight() {
  const calc = () => { const s = 86400 - (Math.floor(Date.now() / 1000) % 86400); return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}m`; };
  const [t, setT] = useState(calc);
  useEffect(() => { const i = setInterval(() => setT(calc()), 20_000); return () => clearInterval(i); }, []);
  return t;
}

function TodaysPicks({ w, onTry }: { w: WalletInfo; onTry(i: ShopItem): void }) {
  const left = useUntilMidnight();
  return (
    <section aria-labelledby="picks-h">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="picks-h" className="font-display text-4xl font-extrabold">Today’s picks</h2>
        <p className="text-ink-2">A quarter off. New ones in <b className="text-ink">{left}</b></p>
      </div>
      <ul className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-3 sm:gap-4 lg:grid-cols-[repeat(4,minmax(0,1fr))]">{w.deals.map((id) => <li key={id}><ItemCard item={shopItem(id)!} w={w} onTry={onTry} label /></li>)}</ul>
    </section>
  );
}

/** Everything you're wearing, on a real little table. Try an item and it goes on here first. */
function FittingRoom({ w, trying, game, onClear }: { w: WalletInfo; trying: ShopItem | null; game: string | null; onClear(): void }) {
  const { data: me } = useMe();
  const [marks, setMarks] = useState<(0 | 1 | null)[]>([0, null, 1, null, 0, null, null, null, 1]);
  const [fx, setFx] = useState<{ id: number; x: number; y: number }[]>([]);
  const [show, setShow] = useState(0);
  const c = useMemo<Cosmetics>(() => (trying && trying.slot !== 'avatar' && trying.slot !== 'gear' ? { ...w.equipped, [trying.slot]: trying.id } : w.equipped), [w.equipped, trying]);
  const gearId = trying?.slot === 'gear' ? trying.id : Object.values(w.equipped.gear ?? {})[0];
  const gear = gearLook(gearId);
  const theme = lookOf(c, 'table');
  const effect = lookOf(c, 'effect');
  const plate = lookOf(c, 'plate');
  const finisher = lookOf(c, 'celebration');
  const avatar = trying?.slot === 'avatar' ? trying.id : me?.avatar ?? 'kite';
  useEffect(() => {
    if (trying?.slot === 'sound') tryPack(trying.look);
    if (trying?.slot === 'celebration') setShow((n) => n + 1);
    if (trying && !['sound', 'celebration'].includes(trying.slot)) play('tap');
  }, [trying]);
  const tap = (i: number, e: React.MouseEvent) => {
    const id = Date.now();
    setMarks((m) => { const n = [...m]; const free = n.map((v, k) => (v === null ? k : -1)).filter((k) => k >= 0); if (!free.length) return [0, null, 1, null, 0, null, null, null, 1]; n[n[i] === null ? i : free[0]!] = 0; return n; });
    setSoundPack(lookOf(c, 'sound'));
    play('move');
    setSoundPack(lookOf(w.equipped, 'sound'));
    if (effect) { setFx((l) => [...l.slice(-3), { id, x: e.clientX, y: e.clientY }]); setTimeout(() => setFx((l) => l.filter((f) => f.id !== id)), 950); if (effect === 'thunder') play('boom'); }
  };
  return (
    <aside aria-label="Fitting room" className="min-w-0 max-xl:order-1 xl:sticky xl:top-8">
      <div className="mb-2 flex items-baseline justify-between"><h2 className="font-display text-2xl font-extrabold">Fitting room</h2>{trying && <button onClick={onClear} className="text-sm font-semibold underline">Take it off</button>}</div>
      <div className={clsx('relative overflow-hidden rounded-3xl border-2 border-[var(--edge)] p-4 shadow-[0_5px_0_var(--edge)]', theme ? `tt tt-${theme}` : 'bg-paper-2')}>
        {gear && <GearBanner look={gear} className={clsx('mb-3 h-11', theme ? 'rounded-xl border-2' : '-mx-4 -mt-4')} />}
        <div className={theme ? 'tt-mat' : undefined}>
          <div className={clsx('flex items-center gap-2.5 rounded-2xl border-2 py-1.5 pl-1.5 pr-3', plate ? `plate plate-${plate}` : 'border-rule bg-paper-2')}>
            <motion.span key={avatar} initial={{ scale: 0.4, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={spring.snap}><Avatar avatar={avatar} size={44} frame={c.frame} /></motion.span>
            <span className="min-w-0 flex-1 truncate font-bold"><PlayerName name={me?.displayName ?? ''} colour={plate ? null : c.nameColour} /></span>
            {gear && <Sticker e={gear.emblem} size={32} />}
            {(trying?.slot === 'dice' || c.dice) && <span className="scale-[.55] -m-4"><ItemArt item={trying?.slot === 'dice' ? trying : shopItem(c.dice)!} /></span>}
          </div>
          <div className="relative mx-auto mt-3 w-48">
            <MiniBoard className="w-full" marks={marks} pieces={[gear?.emblem, undefined]} />
            <div className="absolute inset-0 grid grid-cols-3">{marks.map((_, i) => <button key={i} onClick={(e) => tap(i, e)} aria-label={`Try a move in square ${i + 1}`} className="rounded-lg hover:bg-hi/25" />)}</div>
          </div>
          <p className="mt-2 text-center text-sm text-ink-2">Tap a square to try a move.</p>
          {finisher && <Button size="sm" variant="secondary" className="mt-2 w-full" onClick={() => setShow((n) => n + 1)}>Play the finisher</Button>}
        </div>
      </div>
      {trying ? <Checkout key={trying.id} item={trying} w={w} /> : <SavingFor className="panel mt-4 p-3" />}
      {trying?.slot === 'gear' && !game && <p className="mt-2 text-sm text-ink-3">For {getGame(trying.game!)?.meta.name}.</p>}
      {fx.map((f) => effect && <Burst key={f.id} look={effect} x={f.x} y={f.y} />)}
      {show > 0 && finisher && <Celebration style={finisher as CelebrationStyle} play={show} label={me?.displayName} />}
    </aside>
  );
}

/** Price, buy and save-for, under whatever you're trying on. */
function Checkout({ item, w }: { item: ShopItem; w: WalletInfo }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring.settle} className="panel mt-4 p-4">
      <p className="font-display text-xl font-extrabold leading-tight">{item.name}</p>
      <p className="mb-3 text-sm text-ink-2">{item.description}</p>
      <Buy item={item} w={w} />
    </motion.div>
  );
}

function Buy({ item, w }: { item: ShopItem; w: WalletInfo }) {
  const buy = useBuy();
  const equip = useEquip();
  const toast = useUi((s) => s.toast);
  const { data: user } = useMe();
  const goal = useGoal();
  const [confirm, setConfirm] = useState(false);
  const [got, setGot] = useState(false);
  const owned = w.owned.includes(item.id);
  const equipped = item.slot === 'avatar' ? user?.avatar === item.id : item.slot === 'gear' ? w.equipped.gear?.[item.game!] === item.id : w.equipped[item.slot] === item.id;
  const price = priceToday(item, w.deals);
  const short = price - w.balance;
  const wear = async (on: boolean) => {
    try {
      await equip.mutateAsync({ slot: item.slot, itemId: on ? item.id : null, game: item.game });
      play('tap');
    } catch (e) {
      toast({ title: (e as Error).message, tone: 'bad' });
    }
  };
  if (owned)
    return (
      <>
        <Button size="sm" variant={equipped ? 'secondary' : 'primary'} className="w-full" loading={equip.isPending} onClick={() => void wear(!equipped)} disabled={equipped && item.slot === 'avatar'}>
          {equipped ? (item.slot === 'avatar' ? 'Wearing it' : 'Take off') : 'Use it'}
        </Button>
        <Unwrapped item={item} open={got} onClose={() => setGot(false)} onWear={() => { setGot(false); void wear(true); }} />
      </>
    );
  if (item.mastery) return <MasteryLock item={item} w={w} />;
  return (
    <>
      {short > 0 && <p className="mb-1.5 flex items-center gap-1 text-sm font-semibold text-ink-2"><CoinIcon size={16} /> {price}, {short} more to go</p>}
      {short > 0 ? (
        <Button size="sm" variant="secondary" className="w-full" onClick={() => { setGoal(goal === item.id ? null : item.id); play('tap'); }}>
          {goal === item.id ? 'Saving for this' : 'Save for it'}
        </Button>
      ) : (
        <Button size="sm" variant="highlight" className="w-full" onClick={() => setConfirm(true)} aria-label={`Buy ${item.name} for ${price} coins`}>
          <CoinIcon size={16} /> {price}
        </Button>
      )}
      <Modal open={confirm} onClose={() => setConfirm(false)} title={`Buy ${item.name}?`}>
        <div className="flex flex-col items-center gap-4 text-center">
          <Shelf item={item} className="h-44 w-full rounded-2xl" />
          <p className="text-ink-2">
            <CoinIcon size={16} className="inline align-[-2px]" /> <b>{price}</b> coins. You’ll have <b>{w.balance - price}</b> left.
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setConfirm(false)}>Not now</Button>
            <Button
              variant="highlight"
              loading={buy.isPending}
              onClick={async () => {
                try {
                  await buy.mutateAsync(item.id);
                  setConfirm(false);
                  if (goal === item.id) setGoal(null);
                  play(item.rarity);
                  setGot(true);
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
    </>
  );
}

/** The moment after buying: it's yours, put it on. */
function Unwrapped({ item, open, onClose, onWear }: { item: ShopItem; open: boolean; onClose(): void; onWear(): void }) {
  return (
    <Modal open={open} onClose={onClose} title="It’s yours!">
      <div className="text-center">
        <motion.div initial={{ scale: 0.2, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 11 }}><Shelf item={item} className="h-52 w-full rounded-2xl" /></motion.div>
        <CoinBurst trigger={open} />
        <p className="mt-4 font-display text-2xl font-extrabold">{item.name}</p>
        <p className="text-ink-2">{item.slot === 'gear' ? `Shows in ${getGame(item.game!)?.meta.name}.` : WHERE[item.slot]}</p>
        <div className="mt-5 grid grid-cols-2 gap-3"><Button variant="secondary" onClick={onClose}>Later</Button><Button variant="highlight" onClick={onWear}>Put it on</Button></div>
      </div>
    </Modal>
  );
}

/** The lit display case behind an item. Brighter for rarer things. */
function Shelf({ item, className }: { item: ShopItem; className?: string }) {
  const r = RARE[item.rarity];
  return (
    <div className={clsx('relative isolate grid place-items-center overflow-hidden border-[#17204a]', className)} style={{ background: r.bg }}>
      <span aria-hidden className={clsx('absolute -z-10 size-[34rem]', item.rarity === 'legendary' && 'turn-rays')} style={{ background: `repeating-conic-gradient(${r.ray} 0 9deg, transparent 9deg 18deg)` }} />
      <ItemArt item={item} />
      {item.rarity === 'legendary' && <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden"><span className="sheen absolute -top-6 h-[140%] w-10 rotate-12 bg-white/50" /></span>}
    </div>
  );
}

function ItemCard({ item, w, trying, onTry, label }: { item: ShopItem; w: WalletInfo; trying?: boolean; onTry(i: ShopItem): void; label?: boolean }) {
  const { data: user } = useMe();
  const on = item.slot === 'avatar' ? user?.avatar === item.id : item.slot === 'gear' ? w.equipped.gear?.[item.game!] === item.id : w.equipped[item.slot] === item.id;
  const deal = w.deals.includes(item.id) && !w.owned.includes(item.id);
  return (
    <div data-item={item.id} className={clsx('group relative flex h-full flex-col overflow-hidden rounded-3xl border-2 bg-paper-2 transition duration-200', trying ? 'border-[var(--edge)] shadow-[0_0_0_4px_var(--hi),0_9px_0_var(--edge)]' : 'border-[var(--edge)] shadow-[0_4px_0_var(--edge)] hover:-translate-y-1 hover:shadow-[0_8px_0_var(--edge)]')}>
      <button onClick={() => onTry(item)} className="block text-left" aria-label={`Try ${item.name}`}>
        <Shelf item={item} className="h-36 w-full border-b-2" />
      </button>
      <span className="absolute left-2.5 top-2.5 rounded-full border-2 border-[#17204a] bg-[#fff6e0] px-2 text-xs font-bold capitalize" style={{ color: RARE[item.rarity].ink }}>{item.rarity}</span>
      {on ? <span className="absolute right-2.5 top-2.5 rounded-full border-2 border-[#17204a] bg-[#1f7d53] px-2 text-xs font-bold text-white">On</span> : deal && <span className="absolute right-2 top-2 rotate-6 rounded-lg border-2 border-[#17204a] bg-[#e2473f] px-2 py-0.5 text-sm font-extrabold text-white">−25%</span>}
      <div className="flex flex-1 flex-col p-3.5">
        <p className="font-display text-lg font-extrabold leading-tight">{item.name}</p>
        {label && <p className="text-xs font-semibold text-ink-3">{SLOT_LABELS[item.slot]}{item.game ? `, ${getGame(item.game)?.meta.name}` : ''}</p>}
        {item.description && <p className="mb-3 mt-1 text-sm leading-snug text-ink-2">{item.description}</p>}
        <div className="relative mt-auto">
          {deal && <p className="mb-1 text-sm text-ink-3"><s>{item.price}</s> today only {priceToday(item, w.deals)}</p>}
          <Buy item={item} w={w} />
        </div>
      </div>
    </div>
  );
}

/** Mastery items show how close you are instead of a price. */
function MasteryLock({ item, w }: { item: ShopItem; w: WalletInfo }) {
  const goal = MASTERY_TIERS[MASTERY_REWARD_TIER];
  const have = Math.min(w.mastery[item.game!] ?? 0, goal.at);
  return (
    <div className="text-left">
      <div className="h-3 overflow-hidden rounded-full border-2 border-[var(--edge)] bg-paper-3" role="progressbar" aria-valuenow={have} aria-valuemax={goal.at} aria-label={`Mastery towards ${goal.name}`}>
        <div className="h-full bg-hi" style={{ width: `${(have / goal.at) * 100}%` }} />
      </div>
      <p className="mt-1.5 text-center text-xs text-ink-2">
        {have}/{goal.at} to {goal.name}. Earned, not sold.
      </p>
    </div>
  );
}

/** One medallion per game, for reaching Champion. */
function Medallions({ w }: { w: WalletInfo }) {
  const equip = useEquip();
  const { data: me } = useMe();
  const need = MASTERY_TIERS[MASTERY_REWARD_TIER + 1]!;
  const all = SHOP_ITEMS.filter((i) => i.slot === 'avatar' && i.mastery);
  return (
    <section className="mt-10" aria-labelledby="medal-h">
      <h2 id="medal-h" className="font-display text-3xl font-extrabold">Champion medallions</h2>
      <p className="mb-4 mt-1 text-ink-2">Never for sale. Reach {need.name} in a game ({need.at} mastery points) and wear its medallion.</p>
      <ul className="grid grid-cols-4 gap-3 sm:grid-cols-8">
        {all.map((i) => {
          const has = w.owned.includes(i.id);
          const name = getGame(i.game!)!.meta.name;
          return (
            <li key={i.id}>
              <button disabled={!has || me?.avatar === i.id} onClick={() => void equip.mutateAsync({ slot: 'avatar', itemId: i.id })} title={name} aria-label={has ? `Wear the ${name} medallion` : `${name} medallion, ${w.mastery[i.game!] ?? 0} of ${need.at} points`} className="block w-full text-center">
                <span className={clsx('block transition', has ? 'hover:scale-110' : 'opacity-35 grayscale')}><ItemArtRound id={i.id} /></span>
                <span className="mt-1 block truncate text-xs font-semibold text-ink-2">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
const ItemArtRound = ({ id }: { id: string }) => <span className="block [&>svg]:size-full"><ItemArt item={shopItem(id)!} /></span>;

function GearShelf({ w, game, trying, onTry, onGame }: { w: WalletInfo; game: string | null; trying: ShopItem | null; onTry(i: ShopItem): void; onGame(id: string | null): void }) {
  const games = listGameMeta();
  // Games you play come first.
  const shown = game ? games.filter((g) => g.id === game) : games.slice().sort((a, b) => (w.mastery[b.id] ?? 0) - (w.mastery[a.id] ?? 0));
  return (
    <div className="space-y-9">
      <label className="flex items-center gap-2 text-sm font-semibold">
        Game
        <select value={game ?? ''} onChange={(e) => onGame(e.target.value || null)} className="h-11 rounded-xl border-2 border-rule bg-paper-2 px-3 font-semibold">
          <option value="">All games</option>
          {games.slice().sort((a, b) => a.name.localeCompare(b.name)).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>
      {shown.map((g) => (
        <section key={g.id} aria-labelledby={`gear-${g.id}`}>
          <h2 id={`gear-${g.id}`} className="mb-3 flex items-center gap-3 font-display text-2xl font-extrabold">
            <GameThumb meta={g} className="size-12" />
            <Link to={`/games/${g.id}`} className="hover:underline">{g.name}</Link>
          </h2>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">{gearFor(g.id).map((i) => <li key={i.id}><ItemCard item={i} w={w} trying={trying?.id === i.id} onTry={onTry} /></li>)}</ul>
        </section>
      ))}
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
        <p className="text-sm text-ink-2">{w.loginStreak > 0 ? `${w.loginStreak}-day streak — don’t miss a day!` : 'Bigger every day, with a chakri packet on days 3 and 7.'}</p>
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
              <span className="text-[11px] font-semibold opacity-80">Day {day}</span>
              {day === 3 || day === 7 ? <PacketArt className="-my-1 h-9" /> : <CoinIcon size={24} />}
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
                toast({ title: `+${r.amount} coins${r.packet ? ' and a chakri packet' : ''}`, body: `Day ${r.day} collected`, icon: '🪙', tone: 'good' });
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
          <li className="rounded-xl bg-hi/50 px-3 py-2 text-hi-ink dark:bg-hi/15 dark:text-ink">
            Today’s featured game: <Link to={`/games/${featured.id}`} className="font-bold underline">{featured.name}</Link> pays <b>double</b>.
          </li>
        )}
      </ul>
      <p className="mt-3 text-xs text-ink-3">Longer games pay more. Matches under {COINS.minMatchSeconds}s don’t pay. Coins can’t be bought or cashed out.</p>
    </section>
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

