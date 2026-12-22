import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import clsx from 'clsx';

/** A hand-drawn coin: gold disc, inner ring, a little "R" stamp. */
export function CoinIcon({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={clsx('shrink-0', className)} aria-hidden>
      <circle cx="16" cy="17" r="13" fill="#b8860b" />
      <circle cx="16" cy="15" r="13" fill="#f5c842" stroke="#8a6508" strokeWidth="1.6" />
      <circle cx="16" cy="15" r="9" fill="none" stroke="#c99a2e" strokeWidth="1.6" strokeDasharray="2 2.4" />
      <path d="M12.5 20.5v-11h4a3 3 0 0 1 0 6h-4m4 0 3.2 5" fill="none" stroke="#8a6508" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A number that rolls up/down to its new value. */
export function CountUp({ value, duration = 900, className }: { value: number; duration?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const b = value;
    if (a === b) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      from.current = b;
      setShown(b);
      return;
    }
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = Math.round(a + (b - a) * eased);
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <span className={clsx('tabular-nums', className)}>{shown.toLocaleString()}</span>;
}

/** Coin count pill. Bumps when the balance goes up. */
export function CoinPill({ balance, className, size = 'md' }: { balance: number; className?: string; size?: 'sm' | 'md' }) {
  const prev = useRef(balance);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (balance > prev.current) setBump((b) => b + 1);
    prev.current = balance;
  }, [balance]);
  return (
    <motion.span
      key={bump}
      initial={bump ? { scale: 1.25 } : false}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 400, damping: 12 }}
      className={clsx('inline-flex items-center gap-1.5 rounded-full bg-[#fff4c2] font-display font-bold text-[#6b4e05] ring-2 ring-[#e8c15a]', size === 'sm' ? 'px-2 py-0.5 text-sm' : 'px-3 py-1', className)}
    >
      <CoinIcon size={size === 'sm' ? 16 : 20} />
      <CountUp value={balance} />
    </motion.span>
  );
}

/** Coins that pop out of a point and fly upward. Re-plays when `trigger` changes. */
export function CoinBurst({ trigger, count = 10 }: { trigger: unknown; count?: number }) {
  const [key, setKey] = useState(0);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setKey((k) => k + 1);
  }, [trigger]);
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  return (
    <span className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
      <AnimatePresence>
        {key > 0 &&
          Array.from({ length: count }, (_, i) => {
            const angle = (-Math.PI / 2) + ((i - count / 2) / count) * 2.2;
            const dist = 50 + (i % 3) * 22;
            return (
              <motion.span
                key={`${key}-${i}`}
                className="absolute left-1/2 top-1/2"
                initial={{ x: -10, y: -10, opacity: 1, scale: 0.6 }}
                animate={{ x: Math.cos(angle) * dist - 10, y: Math.sin(angle) * dist - 30, opacity: 0, scale: 1.1, rotate: 360 }}
                transition={{ duration: 0.9, ease: 'easeOut', delay: i * 0.02 }}
              >
                <CoinIcon size={20} />
              </motion.span>
            );
          })}
      </AnimatePresence>
    </span>
  );
}
