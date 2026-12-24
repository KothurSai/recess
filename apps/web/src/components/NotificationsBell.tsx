import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { getGame } from '@recess/shared';
import { api } from '@/lib/api';
import { spring } from '@/lib/motion';
import { timeAgo } from '@/lib/queries';
import { AvatarArt } from './art/avatars';
import { GameThumb } from './GameCover';
import { Medal } from './Moments';
import { Sticker, splitIcon } from './Sticker';

interface Note { id: string; kind: string; title: string; body: string; data: { code?: string; gameId?: string }; readAt: string | null; createdAt: string }

/** What each kind of news looks like: a colour, a picture, and what to do about it. */
const LOOK: Record<string, { tint: string; icon: string }> = {
  invite: { tint: '#2f63e6', icon: '🎮' },
  'friend-request': { tint: '#1f9a6a', icon: '🤝' },
  'friend-accepted': { tint: '#1f9a6a', icon: '🎉' },
  achievement: { tint: '#ffd23f', icon: '🏅' },
  'level-up': { tint: '#7450dd', icon: '🚀' },
  info: { tint: '#f07b34', icon: '📣' },
};

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const btn = useRef<HTMLButtonElement>(null);
  const { data } = useQuery({ queryKey: ['notifications'], queryFn: () => api<{ notifications: Note[]; unread: number }>('/api/notifications'), refetchInterval: 60_000 });
  const unread = data?.unread ?? 0;
  const show = () => {
    setOpen(!open);
    if (!open && unread) void api('/api/notifications/read', { body: {} });
  };
  const close = () => {
    setOpen(false);
    // The highlight stays while you read; it's gone the next time you look.
    void qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button ref={btn} onClick={open ? close : show} aria-expanded={open} className={clsx('relative grid size-11 place-items-center rounded-2xl transition', open ? 'bg-ink text-paper' : 'text-ink-2 hover:bg-ink/8 hover:text-ink')} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
        <motion.svg key={unread} initial={unread ? { rotate: 0 } : false} animate={unread ? { rotate: [0, -18, 15, -10, 6, 0] } : {}} transition={{ duration: 0.8 }} style={{ transformOrigin: '50% 10%' }} viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4" />
        </motion.svg>
        {unread > 0 && !open && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring.snap} className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-paper bg-[#e2473f] px-1 text-[11px] font-bold leading-none text-white">{unread > 9 ? '9+' : unread}</motion.span>}
      </button>
      {createPortal(<AnimatePresence>{open && <Panel notes={data?.notifications ?? []} anchor={btn.current} onClose={close} />}</AnimatePresence>, document.body)}
    </>
  );
}

function Panel({ notes, anchor, onClose }: { notes: Note[]; anchor: HTMLElement | null; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (onClose(), anchor?.focus());
    const out = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && !anchor?.contains(e.target as Node) && onClose();
    window.addEventListener('keydown', key);
    window.addEventListener('pointerdown', out);
    ref.current?.focus();
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', out); };
  }, [onClose, anchor]);
  const today = new Date().toDateString();
  const groups = [['Today', notes.filter((n) => new Date(n.createdAt).toDateString() === today)], ['Earlier', notes.filter((n) => new Date(n.createdAt).toDateString() !== today)]] as const;
  const top = (anchor?.getBoundingClientRect().bottom ?? 60) + 10;
  const fresh = notes.filter((n) => !n.readAt).length;
  return (
    <>
      <motion.div className="fixed inset-0 z-[47] bg-ink/40 sm:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden />
      <motion.div ref={ref} tabIndex={-1} role="dialog" aria-label="Notifications" style={{ ['--top' as string]: `${top}px` }}
        className="fixed inset-x-0 bottom-0 z-[48] flex max-h-[82dvh] flex-col overflow-hidden rounded-t-[28px] border-2 border-[var(--edge)] bg-paper-2 outline-none sm:inset-x-auto sm:bottom-auto sm:right-5 sm:top-[var(--top)] sm:max-h-[min(38rem,80dvh)] sm:w-[25rem] sm:origin-top-right sm:rounded-[28px] sm:shadow-[0_6px_0_var(--edge),0_30px_60px_-24px_#0008]"
        initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 14, scale: 0.97, transition: { duration: 0.14 } }} transition={spring.settle}>
        <header className="relative flex items-center justify-between gap-3 overflow-hidden border-b-2 border-[var(--edge)] bg-[#2f63e6] px-5 py-4 text-white">
          <span aria-hidden className="absolute inset-0 opacity-60" style={{ background: 'repeating-conic-gradient(from 0deg at 88% 120%, #4a7bf4 0 6deg, transparent 6deg 12deg)' }} />
          <h2 className="poster relative text-3xl">What’s new</h2>
          <span className="relative rounded-full bg-[#fff6e0] px-3 py-1 text-sm font-bold text-[#17204a]">{fresh ? `${fresh} new` : 'All read'}</span>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-5 pt-1">
          {!notes.length ? (
            <div className="px-6 py-10 text-center">
              <AvatarArt avatar="bell" className="mx-auto size-24" />
              <p className="mt-4 font-display text-xl font-extrabold">Quiet as an exam hall</p>
              <p className="mt-1 text-ink-2">Invites, friend requests, badges and level-ups land here.</p>
            </div>
          ) : (
            groups.map(([name, list]) => list.length > 0 && (
              <section key={name} aria-label={name}>
                <h3 className="sticky top-0 z-10 bg-paper-2 px-2 pb-1 pt-3 text-sm font-bold text-ink-3">{name}</h3>
                <ul className="space-y-1.5">{list.map((n, i) => <Item key={n.id} n={n} i={i} onClose={onClose} />)}</ul>
              </section>
            ))
          )}
        </div>
      </motion.div>
    </>
  );
}

function Item({ n, i, onClose }: { n: Note; i: number; onClose(): void }) {
  const look = LOOK[n.kind] ?? LOOK.info!;
  const [emoji, title] = splitIcon(n.title);
  const game = n.kind === 'invite' ? getGame(n.data.gameId ?? n.body)?.meta : undefined;
  const [href, cta] =
    n.kind === 'invite' && n.data.code ? [`/r/${n.data.code}`, `Join room ${n.data.code}`]
    : n.kind === 'friend-request' ? ['/friends', 'See request']
    : /unlocked/i.test(n.body) && n.kind === 'info' ? ['/shop', 'Put it on']
    : [null, null];
  const body = game ? game.name : n.body;
  return (
    <motion.li initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring.settle, delay: Math.min(i, 7) * 0.035 }} className={clsx('relative flex items-start gap-3.5 rounded-2xl p-3 transition-colors', n.readAt ? 'hover:bg-paper-3' : 'bg-paper-3 ring-2 ring-[var(--rule)]')}>
      {game ? <GameThumb meta={game} className="size-12" /> : n.kind === 'achievement' ? <span className="-my-0.5"><Medal icon={emoji ?? look.icon} xp={150} size={50} /></span> : <span className="grid size-12 shrink-0 place-items-center rounded-2xl border-2 border-[#17204a]" style={{ background: look.tint }}><Sticker e={emoji ?? look.icon} size={32} /></span>}
      <div className="min-w-0 flex-1">
        <p className="font-bold leading-snug">{title}</p>
        {body && <p className="text-sm leading-snug text-ink-2">{body}</p>}
        <p className="mt-1 text-xs font-semibold text-ink-3">{timeAgo(n.createdAt)}</p>
        {href && <Link to={href} onClick={onClose} className="press press-sm mt-2 inline-flex h-9 items-center rounded-xl bg-hi px-3.5 text-sm font-bold text-hi-ink">{cta}</Link>}
      </div>
      {!n.readAt && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#e2473f]" aria-label="New" />}
    </motion.li>
  );
}
