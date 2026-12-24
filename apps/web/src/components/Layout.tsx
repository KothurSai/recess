import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { Suspense, useEffect, type ReactNode } from 'react';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';
import { Avatar, Logo, Spinner } from './ui';
import { CoinPill } from './Coins';
import { useWallet } from '@/lib/economy';
import { ThemeToggle } from './ThemeToggle';
import { NotificationsBell } from './NotificationsBell';
import { OpponentSearch } from './OpponentSearch';
import { motion } from 'framer-motion';
import { ease, spring } from '@/lib/motion';
import { setSoundPack } from '@/lib/sound';
import { lookOf } from './Gear';
import { Footer } from './Footer';

const Icon = {
  home: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />,
  games: <path d="M4 6h7v7H4zM13 6h7v7h-7zM4 15h7v5H4zM13 15h7v5h-7z" />,
  trophy: <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8" />,
  friends: <path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5.5a3 3 0 0 1 0 5.6M18 14c2 .8 3 3 3 6" />,
  desk: <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6zM9 12l2 2 4-4" />,
  album: <path d="M4 8.5 13 6l3 11.5-9 2.4zM12 5l7.5 2-3 11.3" />,
  shop: <path d="M4 9h16l-1.5 11h-13zM4 9l2-5h12l2 5M9 13v3M15 13v3M4 9c0 1.5 1.3 2.5 2.7 2.5S9.3 10.5 9.3 9c0 1.5 1.2 2.5 2.7 2.5S14.7 10.5 14.7 9c0 1.5 1.3 2.5 2.6 2.5S20 10.5 20 9" />,
};

function NavIcon({ d }: { d: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d}
    </svg>
  );
}

const links = [
  { to: '/home', label: 'Home', icon: Icon.home, auth: true },
  { to: '/games', label: 'Games', icon: Icon.games },
  { to: '/album', label: 'Album', icon: Icon.album },
  { to: '/shop', label: 'Shop', icon: Icon.shop },
  { to: '/leaderboards', label: 'Ranks', icon: Icon.trophy },
  { to: '/friends', label: 'Friends', icon: Icon.friends, auth: true },
];

/**
 * App frame. On desktop, navigation lives in the notebook's red margin rail on the left;
 * on phones it becomes a bottom tab bar. Inside a live game the chrome steps back.
 */
export function Layout() {
  const { data: user } = useMe();
  const loc = useLocation();
  const inRoom = loc.pathname.startsWith('/r/');
  const snap = useRoom((s) => s.snap);
  // While a game is on, a phone screen belongs to the board. Leave, chat and sound sit above it.
  const focus = inRoom && snap?.status === 'playing';
  const activeCode = snap && snap.status !== 'lobby' && !inRoom ? snap.code : null;
  const visible = links.filter((l) => !l.auth || user);
  // Staff reach the desk from the margin on a computer, and from Settings on a phone.
  const rail = user && user.role !== 'player' ? [...visible, { to: '/mod', label: 'Desk', icon: Icon.desk }] : visible;
  const { data: wallet } = useWallet();
  const pack = lookOf(wallet?.equipped, 'sound');
  useEffect(() => setSoundPack(pack), [pack]);

  return (
    <div className="ruled min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-hi focus:px-3 focus:py-2">
        Skip to content
      </a>
      {/* Margin rail (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-24 flex-col items-center border-r-2 border-margin/70 bg-paper py-5 lg:flex">
        <Link to={user ? '/home' : '/'} aria-label="RECESS home">
          <svg viewBox="0 0 40 40" className="size-11" aria-hidden>
            <rect x="2.5" y="2.5" width="35" height="35" rx="10" fill="#ffd83f" stroke="#17204a" strokeWidth="2.5" />
            <path d="M12 28 28 12M12 12l16 16" stroke="#17204a" strokeWidth="5" strokeLinecap="round" />
          </svg>
        </Link>
        <nav className="mt-6 flex w-full flex-1 flex-col gap-1.5" aria-label="Main">
          {rail.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                clsx('group flex w-full flex-col items-center gap-1 py-1.5 text-xs font-bold', isActive ? 'text-ink' : 'text-ink-2 hover:text-ink')
              }
            >
              {({ isActive }) => (
                <>
                  <span className="relative grid h-10 w-14 place-items-center">
                    {/* One highlight that glides between items and always stays inside the rail. */}
                    {isActive ? <motion.span layoutId="rail-now" transition={spring.settle} className="absolute inset-0 rounded-2xl border-2 border-[var(--edge)] bg-hi" /> : <span className="absolute inset-0 rounded-2xl transition group-hover:bg-ink/8" />}
                    <span className={clsx('relative transition-transform group-hover:scale-110', isActive && 'text-hi-ink')}><NavIcon d={l.icon} /></span>
                  </span>
                  {l.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="flex flex-col items-center gap-3">
          {wallet && (
            <Link to="/shop" aria-label={`${wallet.balance} coins — open the shop`} className="rounded-full">
              <CoinPill balance={wallet.balance} size="sm" />
            </Link>
          )}
          <ThemeToggle />
          {user ? (
            <Link to={`/u/${user.username}`} aria-label="Your profile" className="rounded-full">
              <Avatar avatar={user.avatar} size={44} frame={wallet?.equipped.frame} />
            </Link>
          ) : (
            <Link to="/login" className="text-sm font-semibold underline decoration-2 underline-offset-4">
              Sign in
            </Link>
          )}
        </div>
      </aside>

      {/* Top bar (mobile/tablet) */}
      <header className={clsx('sticky top-0 z-30 flex items-center justify-between border-b-2 border-margin/60 bg-paper/95 px-4 py-2.5 backdrop-blur lg:hidden', focus && 'max-sm:hidden')}>
        <Link to={user ? '/home' : '/'} aria-label="RECESS home">
          <Logo className="text-xl" />
        </Link>
        <div className="flex items-center gap-1">
          {wallet && (
            <Link to="/shop" aria-label={`${wallet.balance} coins — open the shop`} className="mr-1">
              <CoinPill balance={wallet.balance} size="sm" />
            </Link>
          )}
          {user && <NotificationsBell />}
          <ThemeToggle />
          {user ? (
            <Link to={`/u/${user.username}`} aria-label="Your profile" className="ml-1">
              <Avatar avatar={user.avatar} size={34} frame={wallet?.equipped.frame} />
            </Link>
          ) : (
            <Link to="/login" className="ml-2 font-semibold">
              Sign in
            </Link>
          )}
        </div>
      </header>

      {!inRoom && <div className="hidden lg:fixed lg:right-6 lg:top-5 lg:z-30 lg:block">{user && <NotificationsBell />}</div>}

      <main id="main" className={clsx('mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:pb-16 lg:pl-32 lg:pt-10', inRoom && 'max-w-7xl', focus && 'max-sm:pb-8 max-sm:pt-3')}>
        {activeCode && (
          <Link to={`/r/${activeCode}`} className="mb-6 press flex items-center justify-between gap-3 rounded-2xl bg-hi px-4 py-3 font-semibold text-hi-ink">
            <span>Your room is still open</span>
            <span className="underline decoration-2 underline-offset-4">Back to room {activeCode}</span>
          </Link>
        )}
        <Suspense
          fallback={
            <div className="grid min-h-[50vh] place-items-center text-ink-3">
              <Spinner className="size-7" />
            </div>
          }
        >
          {/* Pages turn rather than blink. Rooms keep one key so a game never remounts. */}
          <motion.div key={inRoom ? 'room' : loc.pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>
            <Outlet />
          </motion.div>
          {!inRoom && <Footer />}
        </Suspense>
      </main>
      {!inRoom && <OpponentSearch />}

      {/* Bottom tabs (phones) */}
      <nav className={clsx('fixed inset-x-0 bottom-0 z-30 flex justify-around border-t-2 border-rule bg-paper/95 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 backdrop-blur lg:hidden', focus && 'max-sm:hidden')} aria-label="Main">
        {visible.map((l) => (
          <NavLink key={l.to} to={l.to} className={({ isActive }) => clsx('flex min-w-12 flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 text-[11px] font-bold', isActive ? 'text-ink' : 'text-ink-3')}>
            {({ isActive }) => (
              <>
                <span className={clsx('rounded-full border-2 px-3 py-0.5', isActive ? 'border-[var(--edge)] bg-hi text-hi-ink' : 'border-transparent')}>
                  <NavIcon d={l.icon} />
                </span>
                {l.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
