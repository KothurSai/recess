import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useUi } from '@/stores/ui';
import { spring } from '@/lib/motion';
import { Sticker, splitIcon } from './Sticker';

export function Toaster() {
  const { toasts, dismiss } = useUi();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:items-end sm:pr-6" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const [emoji, title] = splitIcon(t.title);
          const icon = t.icon ?? emoji;
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -24, scale: 0.9, rotate: -1.5 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, x: 60, transition: { duration: 0.16 } }}
              transition={spring.settle}
              className="pointer-events-auto flex w-full max-w-sm items-stretch overflow-hidden rounded-2xl border-2 border-[var(--edge)] bg-paper-2 shadow-[0_4px_0_var(--edge)]"
              role={t.tone === 'bad' ? 'alert' : 'status'}
            >
              <span aria-hidden className={clsx('grid w-14 shrink-0 place-items-center border-r-2 border-[var(--edge)] text-white', t.tone === 'bad' ? 'bg-[#e2473f]' : t.tone === 'good' ? 'bg-[#1f9a6a]' : 'bg-[#2f63e6]')}>
                {icon ? <Sticker e={icon} size={36} /> : <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">{t.tone === 'bad' ? <path d="M12 6v7M12 18h.01" /> : t.tone === 'good' ? <path d="M5 12.5l4.5 4.5L19 7" /> : <path d="M12 11v7M12 6h.01" />}</svg>}
              </span>
              <div className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5 pr-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug">{title}</p>
                  {t.body && <p className="text-sm leading-snug text-ink-2">{t.body}</p>}
                </div>
                {t.action && <Link to={t.action.href} onClick={() => dismiss(t.id)} className="press press-sm inline-flex h-9 shrink-0 items-center rounded-xl bg-hi px-3.5 text-sm font-bold text-hi-ink">{t.action.label}</Link>}
                <button onClick={() => dismiss(t.id)} className="grid size-8 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-ink/8 hover:text-ink" aria-label="Dismiss">✕</button>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
