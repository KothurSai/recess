import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { getGame, masteryFor } from '@recess/shared';
import { Button, Modal, PageHeader, Segmented, Spinner } from '@/components/ui';
import { GameCover, LockedCard } from '@/components/GameCover';
import { useCreateRoom } from '@/components/PlayActions';
import { album, EDGE_NAME } from '@/lib/album';
import { useWallet } from '@/lib/economy';
import { spring } from '@/lib/motion';
import { useMe } from '@/stores/auth';

/** Every game's card. Playing a game puts its card in; playing it more improves the edge. */
export default function Album() {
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
