import clsx from 'clsx';
import { motion } from 'framer-motion';
import { MASTERY_REWARD_TIER, MASTERY_TIERS, masteryFor, masteryItem } from '@recess/shared';
import { ease } from '@/lib/motion';
import { Sticker } from './Sticker';

/** Five pips and a progress line for one game. */
export function MasteryTrack({ points, gameId }: { points: number; gameId: string }) {
  const m = masteryFor(points);
  const item = masteryItem(gameId);
  return (
    <div className="max-w-xl">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-xl font-bold">{m.name}</p>
        <p className="text-sm text-ink-2">{m.next ? `${points} of ${m.next.at} to ${m.next.name}` : `${points} points. That’s the top.`}</p>
      </div>
      <ol className="mt-3 flex items-center" aria-label="Mastery tiers">
        {MASTERY_TIERS.map((t, i) => (
          <li key={t.name} className={clsx('flex items-center', i > 0 && 'flex-1')}>
            {i > 0 && (
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-rule">
                <motion.span className="block h-full origin-left rounded-full bg-ink" initial={{ scaleX: 0 }} animate={{ scaleX: i <= m.tier ? 1 : i === m.tier + 1 ? m.into : 0 }} transition={{ duration: 0.7, delay: i * 0.12, ease }} />
              </span>
            )}
            <span title={t.name} className={clsx('grid size-9 place-items-center rounded-full border-2 text-sm font-bold', i <= m.tier ? 'border-ink bg-hi text-hi-ink' : 'border-rule text-ink-3')}>
              {i === MASTERY_REWARD_TIER && item ? <Sticker e={item.look.split('|')[0]!} size={26} /> : i + 1}
            </span>
          </li>
        ))}
      </ol>
      {item && m.tier < MASTERY_REWARD_TIER && <p className="mt-2 text-sm text-ink-2">Reach {MASTERY_TIERS[MASTERY_REWARD_TIER].name} to unlock “{item.name}”. It can’t be bought.</p>}
    </div>
  );
}
