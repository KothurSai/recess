import { useState } from 'react';
import { CALL_GAMES, callUrl, type RoomSnapshot } from '@recess/shared';
import { emit } from '@/lib/socket';
import { useUi } from '@/stores/ui';
import { Button, Input, Modal } from './ui';

const Cam = () => <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden><rect x="3" y="6" width="12" height="12" rx="3" /><path d="M15 11l6-3.5v9L15 13" /></svg>;

/** Talk while you play: share a Meet or Zoom link with everyone in a private room. */
export function RoomCall({ snap, me }: { snap: RoomSnapshot; me: string }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useUi((s) => s.toast);
  if (!snap.isPrivate || snap.players.filter((p) => !p.isBot).length < 2 || !snap.players.some((p) => p.id === me)) return null;
  const send = async (url: string | null) => {
    setBusy(true);
    const r = await emit('room:call', { url });
    setBusy(false);
    if (!r.ok) return toast({ title: r.error, tone: 'bad' });
    setOpen(false);
    setLink('');
  };
  const ok = !!callUrl(link);
  if (snap.call) {
    const mine = snap.call.by === me || snap.hostId === me;
    return (
      <span className="inline-flex items-center gap-1">
        <a href={snap.call.url} target="_blank" rel="noopener noreferrer" className="press press-sm inline-flex h-9 items-center gap-2 rounded-xl bg-[#1f7d53] px-3 text-sm font-bold text-white"><Cam /> Join call</a>
        {mine && <button onClick={() => void send(null)} aria-label="Remove the call" title="Remove the call" className="grid size-9 place-items-center rounded-lg text-ink-3 hover:text-ink">✕</button>}
      </span>
    );
  }
  return (
    <>
      <Button size="sm" variant={CALL_GAMES.has(snap.gameId) ? 'highlight' : 'ghost'} onClick={() => setOpen(true)} aria-label="Start a video call"><Cam /> <span className="max-sm:hidden">Video call</span></Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Play on a call">
        <p className="text-ink-2">See and hear each other while you play. Open a new call, copy its link, and paste it here: everyone in the room gets a Join button.</p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" className="press inline-flex h-12 items-center justify-center rounded-xl bg-paper-2 font-bold">New Google Meet</a>
          <a href="https://zoom.us/start/videomeeting" target="_blank" rel="noopener noreferrer" className="press inline-flex h-12 items-center justify-center rounded-xl bg-paper-2 font-bold">New Zoom call</a>
        </div>
        <form className="mt-5 space-y-3" onSubmit={(e) => { e.preventDefault(); if (ok) void send(link); }}>
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste the call link" aria-label="Call link" invalid={link.length > 8 && !ok} inputMode="url" autoComplete="off" />
          {link.length > 8 && !ok && <p className="text-sm text-bad">That isn’t a Google Meet or Zoom link. It should look like meet.google.com/abc-defg-hij.</p>}
          <Button type="submit" size="lg" variant="highlight" className="w-full" disabled={!ok} loading={busy}>Share with the room</Button>
        </form>
      </Modal>
    </>
  );
}
