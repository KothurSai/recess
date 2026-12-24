import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { CHAKRI_FINISHES, chakriId, getGame, masteryFor, parseChakri } from '@recess/shared';
import { Button, Modal, PageHeader, Segmented, Spinner } from '@/components/ui';
import { GameCover, LockedCard } from '@/components/GameCover';
import { useCreateRoom } from '@/components/PlayActions';
import { album, EDGE_NAME } from '@/lib/album';
import { useWallet } from '@/lib/economy';
import { spring } from '@/lib/motion';
import { play } from '@/lib/sound';
import { Chakri, chakriName } from '@/components/Chakri';
import { PacketMeter } from '@/components/PacketOpener';
import { useMe } from '@/stores/auth';

export default function Album() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'chakris' ? 'chakris' : 'cards';
  return (
    <div>
      <div className="mb-7"><Segmented label="Collection" value={tab} onChange={(t) => setParams(t === 'cards' ? {} : { tab: t }, { replace: true })} options={[{ value: 'cards', label: 'Cards' }, { value: 'chakris', label: 'Chakris' }]} /></div>
      {tab === 'cards' ? <Cards /> : <Chakris />}
    </div>
  );
}

/** The spinning discs from the chips packets: four finishes for every game. */
function Chakris() {
  const { data: me } = useMe();
  const { data: w } = useWallet();
  const [open, setOpen] = useState<string | null>(null);
  const keeps = !!me && !me.isGuest;
  if (keeps && !w) return <Spinner />;
  const owned = new Set(w?.owned.filter((i) => parseChakri(i)));
  const sets = album(w?.mastery ?? {}).map((c) => ({ id: c.id, meta: getGame(c.id)!.meta, n: [1, 2, 3, 4].filter((k) => owned.has(chakriId(c.id, k))).length })).sort((a, b) => b.n - a.n);
  const finish = open ? CHAKRI_FINISHES[parseChakri(open)!.n - 1]! : null;
  return (
    <div>
      <PageHeader title="Chakris" sub={keeps ? 'The spinning discs from every packet of chips. Play to fill a packet, tear it open, and finish a set of four for 100 coins.' : <>Chakris are kept for registered players. <Link to="/register" className="font-semibold underline">Create a free account</Link> and your first packet is waiting.</>} />
      <div className="mb-9 grid gap-4 md:grid-cols-2">
        <PacketMeter />
        <section className="panel p-5" aria-label="What’s in a packet">
          <h2 className="font-display text-2xl font-extrabold">What’s in a packet</h2>
          <ul className="mt-3 grid grid-cols-4 gap-2 text-center">{CHAKRI_FINISHES.map((f) => <li key={f.n}><Chakri id={chakriId('ludo', f.n)} className="mx-auto w-16" /><p className="mt-1.5 text-sm font-bold leading-tight">{f.name}</p><p className="text-sm text-ink-3">{f.odds}%</p></li>)}</ul>
          <p className="mt-3 text-sm text-ink-2">One chakri, never one you have. Packets are only earned, never sold.</p>
        </section>
      </div>
      <p className="mb-4 font-display text-2xl font-extrabold">{owned.size} of 128 found</p>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {sets.map((s) => (
          <li key={s.id} className={clsx('rounded-2xl border-2 p-4', s.n === 4 ? 'border-[var(--edge)] bg-hi text-hi-ink shadow-[0_4px_0_var(--edge)]' : 'border-rule bg-paper-2')}>
            <p className="mb-2.5 flex items-center justify-between gap-2 font-bold"><span className="truncate">{s.meta.name}</span><span className="text-sm opacity-75">{s.n === 4 ? 'Full set!' : `${s.n}/4`}</span></p>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((n) => { const id = chakriId(s.id, n); const has = owned.has(id); return <button key={n} disabled={!has} onClick={() => { play('whoosh'); setOpen(id); }} aria-label={has ? chakriName(id) : `${chakriName(id)}, not found yet`}><Chakri id={id} found={has} /></button>; })}
            </div>
          </li>
        ))}
      </ul>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? chakriName(open) : ''}>
        {open && finish && (
          <div className="text-center">
            <Flick id={open} />
            <p className="mt-4 text-ink-2">{finish.odds} in every 100 packets has a {finish.name} finish.</p>
            <p className="mt-1 text-sm text-ink-3">Tap it to spin.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

/** A disc you can flick; it slows down like the real thing. */
function Flick({ id }: { id: string }) {
  const [turns, setTurns] = useState(1);
  return <motion.button onClick={() => { play('whoosh'); setTurns((t) => t + 4 + Math.random() * 3); }} aria-label="Spin it" initial={{ rotate: -360, scale: 0.6 }} animate={{ rotate: turns * 360, scale: 1 }} transition={{ rotate: { duration: 2.6, ease: [0.1, 0.8, 0.2, 1] }, scale: spring.settle }} className="mx-auto block w-56 rounded-full"><Chakri id={id} /></motion.button>;
}

/** Every game's card. Playing a game puts its card in; playing it more improves the edge. */
function Cards() {
  const { data: me } = useMe();
  const { data: w } = useWallet();
  const [show, setShow] = useState<'all' | 'have' | 'need'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const { create, busy } = useCreateRoom();
  const keeps = !!me && !me.isGuest;
  if (keeps && !w) return <Spinner />;
  const cards = album(w?.mastery ?? {});
  const have = cards.filter((c) => c.owned);
  const shown = cards.filter((c) => show === 'all' || (show === 'have') === c.owned);
  const card = cards.find((c) => c.id === open);
  const meta = card && getGame(card.id)!.meta;
  const next = card && masteryFor(card.points).next;
  return (
    <div>
      <PageHeader title="Card album" sub={keeps ? 'Play a game to add its card. Keep playing to turn its edge bronze, silver and gold.' : <>Cards are kept for registered players. <Link to="/register" className="font-semibold underline">Create a free account</Link> to start your album.</>}>
        <Button variant="highlight" loading={busy} onClick={() => void create('trump-cards')} disabled={!me}>Play Trump Cards</Button>
      </PageHeader>

      <div className="mb-8 flex flex-wrap items-center justify-between gap-5">
        <div className="min-w-60 flex-1">
          <p className="font-display text-2xl font-extrabold">{have.length} of {cards.length} collected</p>
          <div className="mt-2 h-5 max-w-lg overflow-hidden rounded-full border-2 border-[var(--edge)] bg-paper-3" role="progressbar" aria-valuenow={have.length} aria-valuemax={cards.length} aria-label="Cards collected">
            <motion.div className="h-full origin-left bg-hi" initial={{ scaleX: 0 }} animate={{ scaleX: have.length / cards.length }} transition={spring.settle} />
          </div>
        </div>
        <Segmented label="Show" value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'have', label: 'Collected' }, { value: 'need', label: 'Missing' }]} />
      </div>

      {shown.length === 0 && <p className="text-lg text-ink-2">{show === 'have' ? 'Nothing here yet. Play any game to get its card.' : 'Nothing missing. You have the full deck!'}</p>}
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-5 lg:grid-cols-6">
        {shown.map((c) => {
          const m = getGame(c.id)!.meta;
          return (
            <li key={c.id}>
              <button onClick={() => setOpen(c.id)} className="block w-full text-left" aria-label={c.owned ? `${m.name}, ${EDGE_NAME[c.foil].toLowerCase()} edge` : `${m.name}, not collected yet`}>
                {c.owned ? <GameCover meta={m} foil={c.foil} /> : <LockedCard meta={m} />}
              </button>
              <p className={clsx('mt-2 truncate text-center text-sm font-semibold', !c.owned && 'text-ink-3')}>{m.name}</p>
            </li>
          );
        })}
      </ul>

      <Modal open={!!card} onClose={() => setOpen(null)} title={meta?.name ?? ''}>
        {card && meta && (
          <div className="space-y-5">
            <motion.div className="mx-auto w-60" initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={spring.settle} style={{ transformPerspective: 900 }}>
              {card.owned ? <GameCover meta={meta} foil={card.foil} stats /> : <LockedCard meta={meta} />}
            </motion.div>
            <p className="text-center text-ink-2">
              {card.owned ? <>{EDGE_NAME[card.foil]} edge. {next ? `${next.at - card.points} more mastery points to ${next.name}.` : 'That’s as good as it gets.'}</> : `Finish one game of ${meta.name} to turn this card over.`}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link to={`/games/${card.id}`} className="press inline-flex h-11 items-center justify-center rounded-xl bg-paper-2 font-bold">See the game</Link>
              <Button variant="highlight" loading={busy} disabled={!me} onClick={() => void create(card.id)}>Play it</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
