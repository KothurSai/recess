import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { avatarEmoji, shopItem } from '@recess/shared';
import { serverNow } from '@/stores/room';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'highlight';

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-paper hover:bg-ink/90 shadow-ink',
  highlight: 'bg-hi text-hi-ink hover:brightness-95 shadow-ink',
  secondary: 'bg-paper-2 text-ink border-2 border-ink/80 hover:bg-paper-3',
  ghost: 'text-ink hover:bg-ink/5',
  danger: 'bg-paper-2 text-bad border-2 border-bad/70 hover:bg-bad/10',
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }
>(function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex select-none items-center justify-center gap-2 rounded-xl font-semibold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' && 'h-9 px-3 text-sm',
        size === 'md' && 'h-11 px-5 text-[15px]',
        size === 'lg' && 'h-14 px-7 text-lg',
        variants[variant],
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
});

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={clsx('animate-spin', className ?? 'size-5')} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }>(function Input(
  { className, invalid, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      className={clsx(
        'h-11 w-full rounded-xl border-2 bg-paper-2 px-3.5 text-[15px] text-ink placeholder:text-ink-3 focus:outline-none focus-visible:border-c-blue',
        invalid ? 'border-bad' : 'border-rule',
        className,
      )}
      {...rest}
    />
  );
});

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-ink-2">
        {label}
      </label>
      {children(id)}
      {error ? <p className="text-sm text-bad">{error}</p> : hint ? <p className="text-sm text-ink-3">{hint}</p> : null}
    </div>
  );
}

const AVATAR_BG = ['bg-c-yellow', 'bg-c-blue', 'bg-c-green', 'bg-c-orange', 'bg-c-purple', 'bg-c-red'];

/** Avatar chip. `frame` is a shop frame item id; it draws a decorative ring (see .frame-* in CSS). */
export function Avatar({ avatar, size = 40, ring, className, online, frame }: { avatar: string; size?: number; ring?: boolean; className?: string; online?: boolean; frame?: string | null }) {
  const idx = Math.abs([...avatar].reduce((a, c) => a + c.charCodeAt(0), 0)) % AVATAR_BG.length;
  const look = shopItem(frame)?.slot === 'frame' ? shopItem(frame)!.look : null;
  return (
    <span
      className={clsx('relative inline-grid shrink-0 place-items-center rounded-full', AVATAR_BG[idx], ring && 'ring-4 ring-hi', look && `frame frame-${look}`, className)}
      style={{ width: size, height: size }}
    >
      <span style={{ fontSize: size * 0.56, lineHeight: 1 }} aria-hidden>
        {avatarEmoji(avatar)}
      </span>
      {look === 'crown' && (
        <span className="absolute -top-[38%] left-1/2 -translate-x-1/2 rotate-[-8deg]" style={{ fontSize: size * 0.42 }} aria-hidden>
          👑
        </span>
      )}
      {online !== undefined && (
        <span className={clsx('absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-paper', online ? 'bg-good' : 'bg-ink-3')} aria-label={online ? 'online' : 'offline'} />
      )}
    </span>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose(): void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    setTimeout(() => ref.current?.querySelector<HTMLElement>('input,button,[tabindex]')?.focus(), 30);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus();
    };
  }, [open, onClose]);
  // Rendered on <body>: a page that is mid-transition would otherwise trap the fixed overlay.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-end bg-ink/40 p-0 sm:place-items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={clsx('max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-paper-2 p-6 shadow-ink sm:rounded-3xl', wide ? 'sm:max-w-2xl' : 'sm:max-w-md')}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="font-display text-2xl font-bold">{title}</h2>
              <button onClick={onClose} className="-mr-2 -mt-1 rounded-lg p-2 text-ink-3 hover:text-ink" aria-label="Close">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Countdown to a server deadline. Renders a pencil-line bar plus seconds. */
export function Countdown({ deadline, total, compact }: { deadline: number | null; total?: number; compact?: boolean }) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(serverNow()), 200);
    return () => clearInterval(t);
  }, [deadline]);
  if (!deadline) return null;
  const left = Math.max(0, deadline - now);
  const secs = Math.ceil(left / 1000);
  const pct = total ? Math.min(100, (left / (total * 1000)) * 100) : null;
  const urgent = secs <= 5;
  return (
    <div className={clsx('flex items-center gap-2', compact ? 'text-sm' : 'text-base')} role="timer" aria-live="off" aria-label={`${secs} seconds left`}>
      {pct !== null && (
        <div className="h-2 w-24 overflow-hidden rounded-full bg-rule sm:w-32">
          <div className={clsx('h-full rounded-full transition-[width] duration-200 ease-linear', urgent ? 'bg-bad' : 'bg-ink')} style={{ width: `${pct}%` }} />
        </div>
      )}
      <span className={clsx('font-hand text-2xl font-bold tabular-nums leading-none', urgent && 'text-bad wiggle')} key={urgent ? secs : 'x'}>
        {secs}s
      </span>
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 font-display text-2xl font-extrabold tracking-tight', className)}>
      <svg viewBox="0 0 40 40" className="size-8" aria-hidden>
        <rect x="2" y="2" width="36" height="36" rx="10" fill="var(--hi)" />
        <path d="M12 28 28 12M12 12l16 16" stroke="var(--hi-ink)" strokeWidth="4.5" strokeLinecap="round" />
      </svg>
      RECESS
    </span>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-rule px-6 py-10 text-center">
      <p className="font-display text-lg font-bold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-ink-2">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: { value: NoInfer<T>; label: string }[]; onChange(v: NoInfer<T>): void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-paper-3 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx('rounded-lg px-3 py-1.5 text-sm font-semibold transition', o.value === value ? 'bg-paper-2 text-ink shadow-ink' : 'text-ink-2 hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange(v: boolean): void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-ink-3">{hint}</span>}
      </span>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={clsx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-good' : 'bg-rule')}
      >
        <span className={clsx('absolute top-1 size-5 rounded-full bg-paper-2 shadow transition-all', checked ? 'left-6' : 'left-1')} />
      </button>
    </label>
  );
}

export function PageHeader({ title, children, sub }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-4xl font-extrabold sm:text-5xl">{title}</h1>
        {sub && <p className="mt-2 max-w-xl text-lg text-ink-2">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

/** Bots are always labelled. */
export function BotBadge({ className }: { className?: string }) {
  return <span className={clsx('inline-flex shrink-0 items-center rounded-md border-[1.5px] border-current px-1 text-[11px] font-bold leading-4', className)}>Bot</span>;
}

/** A player name in their shop name colour (solid colours or gradients). */
export function PlayerName({ name, colour, className }: { name: string; colour?: string | null; className?: string }) {
  const look = shopItem(colour)?.slot === 'nameColour' ? shopItem(colour)!.look : null;
  if (!look) return <span className={className}>{name}</span>;
  const gradient = look.startsWith('linear-gradient');
  return (
    <span className={clsx(gradient && 'bg-clip-text text-transparent', 'font-bold', className)} style={gradient ? { backgroundImage: look } : { color: look }}>
      {name}
    </span>
  );
}
