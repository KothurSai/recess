import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { priceToday, shopItem } from '@recess/shared';
import { useWallet } from '@/lib/economy';
import { setGoal, useGoal } from '@/lib/goal';
import { spring } from '@/lib/motion';
import { ItemArt } from './ItemArt';

/** How close you are to the thing you want. */
export function SavingFor({ className, bare }: { className?: string; bare?: boolean }) {
  const { data: w } = useWallet();
  const item = shopItem(useGoal());
  if (!w || !item || item.mastery || w.owned.includes(item.id)) return null;
  const price = priceToday(item, w.deals);
  const left = Math.max(0, price - w.balance);
  return (
    <div className={className}>
      <div className="flex items-center gap-3">
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-[var(--edge)] bg-paper-3"><ItemArt item={item} small /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{left ? `${left} coins to ${item.name}` : `You can afford ${item.name}!`}</p>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full border-2 border-[var(--edge)] bg-paper-3" role="progressbar" aria-valuenow={Math.min(w.balance, price)} aria-valuemax={price} aria-label={`Saving for ${item.name}`}><motion.div className="h-full bg-hi" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (w.balance / price) * 100)}%` }} transition={spring.settle} /></div>
          {!bare && <p className="mt-1 flex gap-3 text-sm"><Link to={`/shop?tab=${item.slot}`} className="font-semibold underline">{left ? 'See it' : 'Go and get it'}</Link><button onClick={() => setGoal(null)} className="text-ink-3 underline">Stop saving</button></p>}
        </div>
      </div>
    </div>
  );
}
