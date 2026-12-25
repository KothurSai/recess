import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import type { RoomSnapshot } from '@recess/shared';
import { emit } from '@/lib/socket';
import { spring } from '@/lib/motion';
import { play } from '@/lib/sound';
import { serverNow, useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';
import { Avatar, Input, PlayerName } from './ui';

type Props = { snap: RoomSnapshot; me: string };
/** One tap, for when both thumbs are busy. */
const QUICK = ['Good luck!', 'Nice one!', 'Your turn', 'Noooo', 'Well played', 'One more?'];

function useSend() {
  const toast = useUi((s) => s.toast);
  return async (text: string) => {
    if (!text.trim()) return false;
    const r = await emit('room:chat', { text });
    if (!r.ok) toast({ title: r.error, tone: 'bad' });
    return r.ok;
  };
}

function Messages({ snap, me }: Props) {
  const chat = useRoom((s) => s.chat);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [chat.length]);
  return (
    <div ref={list} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 py-3" aria-live="polite">
      {chat.length === 0 && <p className="py-4 text-center text-sm text-ink-3">Say hi to the room.</p>}
      {chat.map((m, i) => {
        if (m.from === 'system') return <p key={m.id} className="text-center text-xs text-ink-3">{m.text}</p>;
        const mine = m.from === me;
        const p = snap.players.find((x) => x.id === m.from);
        const again = chat[i - 1]?.from === m.from;
        return (
          <div key={m.id} className={clsx('flex max-w-[88%] items-end gap-2', mine && 'ml-auto flex-row-reverse', again && '!mt-1')}>
            {!mine && <span className="w-7 shrink-0">{!again && p && <Avatar avatar={p.avatar} size={28} />}</span>}
            <div className={clsx('min-w-0', mine && 'text-right')}>
              {!mine && !again && <p className="mb-0.5 text-xs font-semibold text-ink-3"><PlayerName name={m.name} colour={p?.cosmetics?.nameColour} /></p>}
              <p className={clsx('inline-block break-words rounded-2xl px-3 py-1.5 text-left [overflow-wrap:anywhere]', mine ? 'rounded-br-md bg-hi text-hi-ink' : 'rounded-bl-md bg-paper-3')}>{m.text}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Composer({ focus }: { focus?: boolean }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const send = useSend();
  useEffect(() => { if (focus) input.current?.focus({ preventScroll: true }); }, [focus]);
  return (
    <div className="border-t-2 border-rule p-2">
      <div className="mb-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Quick messages">
        {QUICK.map((q) => (
          <button key={q} type="button" onClick={() => void send(q)} className="shrink-0 rounded-full border-2 border-rule bg-paper px-3 py-1 text-sm font-semibold text-ink-2 hover:border-ink hover:text-ink">{q}</button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const t = text;
          setText('');
          if (!(await send(t)) && t.trim()) setText(t);
        }}
      >
        {/* 16px text: anything smaller makes iPhones zoom the page in. */}
        <Input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Message the room" aria-label="Chat message" autoComplete="off" enterKeyHint="send" className="!text-base" />
        <button type="submit" aria-label="Send" disabled={!text.trim()} className="press grid size-11 shrink-0 place-items-center rounded-xl bg-hi text-hi-ink disabled:opacity-50">
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 12h15M13 6l6 6-6 6" /></svg>
        </button>
      </form>
    </div>
  );
}

/** Wide screens: chat sits beside the board all the time. */
export function ChatPanel(p: Props) {
  return (
    <div className="sticky top-6 flex h-[min(34rem,calc(100dvh-3rem))] flex-col overflow-hidden rounded-3xl border-2 border-[var(--edge)] bg-paper-2 shadow-[0_5px_0_var(--edge)]">
      <p className="border-b-2 border-rule px-4 py-2.5 font-display text-lg font-bold">Chat</p>
      <Messages {...p} />
      <Composer />
    </div>
  );
}

/** How much of the window the on-screen keyboard covers (iPhones slide it over the page instead of resizing). */
function useKeyboard(on: boolean) {
  const [px, setPx] = useState(0);
  useEffect(() => {
    const v = window.visualViewport;
    if (!on || !v) return setPx(0);
    const f = () => setPx(Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop)));
    f();
    v.addEventListener('resize', f);
    v.addEventListener('scroll', f);
    return () => {
      v.removeEventListener('resize', f);
      v.removeEventListener('scroll', f);
    };
  }, [on]);
  return px;
}

const SHOW_MS = 6000;

/**
 * Phones, tablets and small laptops: a bar that's always at the bottom of the room. New messages appear
 * on it as they arrive; tapping it opens the chat over the lower part of the screen, so the board stays in view.
 */
export function ChatDock({ snap, me }: Props) {
  const chat = useRoom((s) => s.chat);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const keyboard = useKeyboard(open);
  const last = chat[chat.length - 1];
  const wasLast = useRef(last?.id);

  useEffect(() => { if (open && last) setSeen(last.id); }, [open, last]);
  useEffect(() => {
    if (!last || last.id === wasLast.current) return;
    wasLast.current = last.id;
    if (open || last.from === 'system' || last.from === me) return;
    // Loading the backlog after a refresh isn't news.
    if (serverNow() - last.at > 15_000) return;
    play('tap');
    setFresh(last.id);
    const t = setTimeout(() => setFresh(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [last, open, me]);
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open]);

  const from = seen ? chat.findIndex((m) => m.id === seen) + 1 : 0;
  const unread = open ? 0 : chat.slice(from).filter((m) => m.from !== 'system' && m.from !== me).length;
  const show = !open && fresh ? chat.find((m) => m.id === fresh) : undefined;
  const sender = show && snap.players.find((p) => p.id === show.from);
  // Mid-game, phones hide the bottom tabs, so the bar takes their place. Otherwise it sits on top of them.
  const place = clsx(
    'fixed inset-x-0 z-40 px-2 sm:left-auto sm:right-4 sm:w-[24rem] sm:px-0 lg:bottom-5 lg:right-6 xl:hidden',
    snap.status === 'playing' ? 'bottom-[max(env(safe-area-inset-bottom),8px)] sm:bottom-[5rem]' : 'bottom-[calc(max(env(safe-area-inset-bottom),6px)+4.1rem)] sm:bottom-[5rem]',
  );

  return (
    <div className={place} style={keyboard ? { bottom: keyboard + 6 } : undefined}>
      <AnimatePresence mode="popLayout" initial={false}>
        {open ? (
          <motion.div
            key="sheet"
            role="dialog"
            aria-label="Room chat"
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={spring.settle}
            className="flex flex-col overflow-hidden rounded-3xl border-2 border-[var(--edge)] bg-paper-2 shadow-[0_5px_0_var(--edge)]"
            style={{ height: keyboard ? `min(22rem, calc(100dvh - ${keyboard}px - 5rem))` : 'min(26rem, 55dvh)' }}
          >
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="flex items-center justify-between border-b-2 border-rule px-4 py-2.5 text-left">
              <span className="font-display text-lg font-bold">Chat</span>
              <svg viewBox="0 0 24 24" className="size-6 text-ink-2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
            </button>
            <Messages snap={snap} me={me} />
            <Composer focus />
          </motion.div>
        ) : (
          <motion.button
            key="bar"
            onClick={() => { setFresh(null); setOpen(true); }}
            aria-label={unread ? `Open chat, ${unread} new` : 'Open chat'}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={spring.settle}
            className={clsx('press flex h-12 w-full items-center gap-2.5 rounded-2xl px-3 text-left', show ? 'bg-hi text-hi-ink' : 'bg-paper-2 text-ink')}
          >
            {show && sender ? <Avatar avatar={sender.avatar} size={30} /> : (
              <svg viewBox="0 0 24 24" className="size-6 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 5h16v11H10l-4.5 4v-4H4z" /><path d="M8.5 9.2h7M8.5 12h4.5" /></svg>
            )}
            <span className="min-w-0 flex-1 truncate">
              {show ? <><b>{show.name}:</b> {show.text}</> : <span className="text-ink-2">Message the room</span>}
            </span>
            {unread > 0 && <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-[#c2334a] px-1.5 text-sm font-bold text-white">{unread > 9 ? '9+' : unread}</span>}
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
