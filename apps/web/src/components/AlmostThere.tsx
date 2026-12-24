import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MASTERY_TIERS, PACKET, chakriId, getGame, listGameMeta, masteryFor, parseChakri, priceToday, shopItem } from '@recess/shared';
import { useWallet } from '@/lib/economy';
import { useGoal } from '@/lib/goal';
import { spring } from '@/lib/motion';
import { Chakri, PacketArt } from './Chakri';
import { GameThumb } from './GameCover';
import { ItemArt } from './ItemArt';
import { Medal } from './Moments';

interface Near { id: string; art: ReactNode; title: string; left: string; have: number; of: number; to: string }

/**
 * The few things closest to done. Effort rises as a goal gets near, so show the near ones first
 * instead of burying them on five different pages.
 */
export function useAlmostThere(extra: { level?: { level: number; into: number; needed: number }; homework?: { id: string; title: string; progress: number; target: number; done?: boolean }[] } = {}, gameId?: string): Near[] {
  const { data: w } = useWallet();
  const goal = shopItem(useGoal());
  if (!w) return [];
  const out: Near[] = [];
  if (!w.packets) out.push({ id: 'packet', art: <PacketArt className="h-14" />, title: 'Next chakri packet', left: `${PACKET.size - w.crunches} crunch${PACKET.size - w.crunches > 1 ? 'es' : ''} to go`, have: w.crunches, of: PACKET.size, to: '/games' });
  if (goal && !goal.mastery && !w.owned.includes(goal.id)) {
    const price = priceToday(goal, w.deals);
    out.push({ id: 'goal', art: <span className="grid size-14 place-items-center overflow-hidden rounded-xl"><ItemArt item={goal} small /></span>, title: goal.name, left: w.balance >= price ? 'You can afford it now' : `${price - w.balance} coins to go`, have: Math.min(w.balance, price), of: price, to: `/shop?tab=${goal.slot}` });
  }
  for (const m of listGameMeta()) {
    const pts = w.mastery[m.id] ?? 0;
    const next = masteryFor(pts).next;
    if (pts > 0 && next) out.push({ id: `m-${m.id}`, art: <GameThumb meta={m} className="size-14" />, title: `${m.name}: ${next.name}`, left: `${next.at - pts} points to go`, have: pts - (MASTERY_TIERS.filter((t) => t.at <= pts).at(-1)?.at ?? 0), of: next.at - (MASTERY_TIERS.filter((t) => t.at <= pts).at(-1)?.at ?? 0), to: `/games/${m.id}` });
  }
  const sets = new Map<string, number>();
  for (const i of w.owned) { const c = parseChakri(i); if (c) sets.set(c.game, (sets.get(c.game) ?? 0) + 1); }
  for (const [g, n] of sets) if (n === 3) { const miss = [1, 2, 3, 4].find((k) => !w.owned.includes(chakriId(g, k)))!; out.push({ id: `s-${g}`, art: <Chakri id={chakriId(g, miss)} found={false} className="w-14" />, title: `Full set: ${getGame(g)?.meta.name}`, left: '1 chakri missing', have: 3, of: 4, to: '/album?tab=chakris' }); }
  if (extra.level) out.push({ id: 'level', art: <Medal icon="🚀" xp={300} size={54} />, title: `Class ${extra.level.level + 1}`, left: `${extra.level.needed - extra.level.into} XP to go`, have: extra.level.into, of: extra.level.needed, to: '/games' });
  for (const h of extra.homework ?? []) if (!h.done && h.progress > 0 && h.progress < h.target) out.push({ id: `h-${h.id}`, art: <Medal icon="📝" xp={100} size={54} />, title: h.title, left: `${h.target - h.progress} to go`, have: h.progress, of: h.target, to: '/games' });
  // The game just played counts double: that's the one on your mind.
  const near = (n: Near) => n.have / n.of + (gameId && n.id === `m-${gameId}` ? 0.35 : 0);
  return out.filter((n) => n.have > 0).sort((a, b) => near(b) - near(a)).slice(0, 3);
}

export function AlmostThere({ items, title = 'Almost there' }: { items: Near[]; title?: string }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="near-h">
      <h2 id="near-h" className="mb-4 font-display text-3xl font-extrabold">{title}</h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((n, i) => (
          <motion.li key={n.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring.settle, delay: i * 0.06 }}>
            <Link to={n.to} className="press flex h-full items-center gap-3.5 rounded-2xl bg-paper-2 p-3.5">
              <span className="grid w-14 shrink-0 place-items-center">{n.art}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold leading-tight">{n.title}</span>
                <span className="mt-1.5 block h-3 overflow-hidden rounded-full border-2 border-[var(--edge)] bg-paper-3"><motion.span className="block h-full bg-hi" initial={{ width: 0 }} animate={{ width: `${(n.have / n.of) * 100}%` }} transition={{ ...spring.settle, delay: 0.2 + i * 0.08 }} /></span>
                <span className="mt-1 block text-sm font-semibold text-ink-2">{n.left}</span>
              </span>
            </Link>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
