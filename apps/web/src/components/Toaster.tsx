import { AnimatePresence, motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useUi } from '@/stores/ui';

export function Toaster() {
  const { toasts, dismiss } = useUi();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3 sm:items-end sm:pr-6" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className={clsx(
              'pointer-events-auto w-full max-w-sm rounded-2xl border-2 bg-paper-2 px-4 py-3 shadow-ink',
              t.tone === 'bad' ? 'border-bad' : t.tone === 'good' ? 'border-good' : 'border-ink/20',
            )}
            role={t.tone === 'bad' ? 'alert' : 'status'}
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.title}</p>
                {t.body && <p className="text-sm text-ink-2">{t.body}</p>}
              </div>
              {t.action && (
                <Link to={t.action.href} onClick={() => dismiss(t.id)} className="shrink-0 rounded-lg bg-hi px-3 py-1.5 text-sm font-bold text-hi-ink">
                  {t.action.label}
                </Link>
              )}
              <button onClick={() => dismiss(t.id)} className="-mr-1 shrink-0 p-1 text-ink-3 hover:text-ink" aria-label="Dismiss">
                ✕
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
