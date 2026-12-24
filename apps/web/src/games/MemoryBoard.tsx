import { Sticker, stickerUrl } from '@/components/Sticker';
import clsx from 'clsx';
import { emblems } from '@/components/Gear';
import { ease } from '@/lib/motion';
import { motion } from 'framer-motion';
import { shopItem, type MemoryState } from '@recess/shared';
import { PlayerStrip, SEAT_COLORS, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

type View = Omit<MemoryState, 'cards'> & { cards: (string | null)[] };

export default function MemoryBoard({ game: g, snap, me, isPlayer, act, pending }: BoardProps<View>) {
  const current = g.order[g.turn]!;
  const myTurn = isPlayer && current === me && g.phase === 'pick';
  const cols = g.cards.length <= 16 ? 4 : g.cards.length <= 24 ? 6 : 6;
  const marks = emblems(snap, g.order);
  const seatOf = (id: string) => g.order.indexOf(id);
  // Face-down cards wear your own card back from the shop.
  const back = shopItem(snap.players.find((p) => p.id === me)?.cosmetics?.cardBack)?.look;
  return (
    <div className="space-y-5">
      <PlayerStrip snap={snap} me={me} ids={g.order} colors={Object.fromEntries(g.order.map((p, i) => [p, SEAT_COLORS[i % 4]!]))} scores={g.scores} />
      <TurnBanner snap={snap} me={me} yourTurn={g.flipped.length === 1 ? 'Now find its pair' : 'Your turn — flip two cards'} waitingFor={g.phase === 'peek' ? 'No match — remember them!' : undefined} total={g.cfg.turnSeconds || undefined} />
      <div className="mx-auto grid max-w-2xl gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} role="grid" aria-label="Cards">
        {g.cards.map((c, i) => {
          const owner = g.matchedBy[i];
          const up = c !== null;
          const can = myTurn && !up && !pending;
          return (
            <motion.button
              key={i}
              disabled={!can}
              onClick={() => void act({ type: 'flip', index: i })}
              aria-label={up ? `Card ${i + 1}: ${c}${owner ? `, matched by ${nameOf(g.names, owner)}` : ''}` : `Card ${i + 1}, face down`}
              animate={{ rotateY: up ? 0 : 180 }}
              transition={{ duration: 0.42, ease }}
              className={clsx(
                'relative grid aspect-[3/4] place-items-center rounded-xl border-2 text-3xl sm:text-5xl [transform-style:preserve-3d]',
                up ? 'border-ink/70 bg-paper-2' : clsx('border-ink/80', back ? `cardback-${back}` : 'bg-c-blue'),
                owner && 'opacity-60',
                can && 'cursor-pointer hover:-translate-y-0.5',
              )}
            >
              {up ? (
                <span className="grid w-[72%] place-items-center"><img src={stickerUrl(c)} alt="" draggable={false} className="w-full" onError={(e) => { e.currentTarget.replaceWith(c); }} /></span>
              ) : (
                <span className={clsx('font-hand text-2xl [transform:rotateY(180deg)]', back ? 'opacity-0' : 'text-paper/80')} aria-hidden>
                  ?
                </span>
              )}
              {owner && (marks[owner] ? <Sticker e={marks[owner]!} size={34} className="stamp absolute -right-2 -top-2" /> : <span className={clsx('absolute right-1.5 top-1.5 size-3 rounded-full', SEAT_COLORS[seatOf(owner) % 4])} aria-hidden />)}
            </motion.button>
          );
        })}
      </div>
      <p className="text-center text-sm text-ink-3">Match a pair to keep it and go again. {g.cards.filter((c, i) => g.matchedBy[i] === null).length / 2} pairs left.</p>
    </div>
  );
}
