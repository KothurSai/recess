import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import { getGame } from '@recess/shared';
import { api } from '@/lib/api';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';
import { Button, Logo, Modal } from './ui';

/** The contact address is a setting (VITE_CONTACT_EMAIL in apps/web/.env), so it isn't kept in the code. */
const contact = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim();

/** Whoever made this. Shown in the footer and on the About page, never above the games. */
export const MAKER = {
  name: 'Kothur Sai Reddy',
  links: [
    ...(contact ? [{ label: 'Email', handle: contact, href: `mailto:${contact}`, icon: <path d="M3 6h18v12H3zM3 7l9 7 9-7" /> }] : []),
    { label: 'Instagram', handle: '@kothursaireddy', href: 'https://www.instagram.com/kothursaireddy/', icon: <><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17 7h.01" /></> },
    { label: 'LinkedIn', handle: 'kothur-sai-reddy', href: 'https://www.linkedin.com/in/kothur-sai-reddy/', icon: <><rect x="3.5" y="3.5" width="17" height="17" rx="3" /><path d="M8 10.5v6M8 7.5h.01M12 16.5v-6M12 13q0-2.5 2.2-2.5t2.3 2.5v3.5" /></> },
  ],
};

export const SocialIcon = ({ children, className }: { children: React.ReactNode; className?: string }) => <svg viewBox="0 0 24 24" className={clsx('size-5', className)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;
export const outside = (href: string) => (href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {});

export function Footer({ className }: { className?: string }) {
  const setBug = useUi((s) => s.setBugOpen);
  const link = 'font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline';
  return (
    <footer className={clsx('mt-20 border-t-2 border-rule pt-8 text-sm', className)}>
      <div className="flex flex-wrap items-start justify-between gap-8">
        <div className="max-w-xs">
          <Logo className="text-xl" />
          <p className="mt-3 text-ink-2">Childhood games, live with friends. Found something broken? Telling us would greatly help in improving the site :)</p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => setBug(true)}>Report a bug</Button>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-3 pt-1">
          <Link to="/games" className={link}>Games</Link>
          <Link to="/album" className={link}>Album</Link>
          <Link to="/shop" className={link}>Shop</Link>
          <Link to="/about" className={link}>About</Link>
          <Link to="/legal" className={link}>Terms and privacy</Link>
        </nav>
        <div>
          <p className="text-ink-2">Made by <b className="text-ink">{MAKER.name}</b></p>
          <ul className="mt-2 flex gap-2">
            {MAKER.links.map((l) => <li key={l.label}><a href={l.href} {...outside(l.href)} aria-label={`${l.label}: ${l.handle}`} title={l.handle} className="grid size-11 place-items-center rounded-xl border-2 border-rule text-ink-2 transition hover:-translate-y-0.5 hover:border-[var(--edge)] hover:bg-hi hover:text-hi-ink"><SocialIcon>{l.icon}</SocialIcon></a></li>)}
          </ul>
        </div>
      </div>
    </footer>
  );
}

/** One form, opened from the footer, Settings, the game header and the results. */
export function BugReport() {
  const { bugOpen, setBugOpen, toast } = useUi();
  const { pathname } = useLocation();
  const gameId = useRoom((s) => s.snap?.gameId);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={bugOpen} onClose={() => setBugOpen(false)} title="Report a bug">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          try {
            await api('/api/bugs', { body: { message: text, context: { page: pathname.slice(0, 120), ...(gameId ? { game: gameId } : {}), browser: navigator.userAgent.slice(0, 300), screen: `${innerWidth}x${innerHeight}` } } });
            setText('');
            setBugOpen(false);
            toast({ title: 'Got it, thank you!', body: 'Your report is with the developer.', icon: '🐞', tone: 'good' });
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-ink-2">Something odd, stuck or just annoying? Telling us would greatly help in improving the site :)</p>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={2000} required placeholder="What happened, and what did you expect?" aria-label="What went wrong" className="w-full rounded-xl border-2 border-rule bg-paper-2 p-3 focus:outline-none focus-visible:border-c-blue" />
        {err && <p className="text-sm font-semibold text-bad" role="alert">{err}</p>}
        <p className="text-sm text-ink-3">We attach the page{gameId ? `, the game (${getGame(gameId)?.meta.name})` : ''} and your browser version, so it can be reproduced.</p>
        <Button type="submit" size="lg" variant="highlight" className="w-full" loading={busy} disabled={text.trim().length < 5}>Send report</Button>
      </form>
    </Modal>
  );
}
