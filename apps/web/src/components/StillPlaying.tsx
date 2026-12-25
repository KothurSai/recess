import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getGame } from '@recess/shared';
import { emit } from '@/lib/socket';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';
import { GameThumb } from './GameCover';
import { Button, Modal } from './ui';

function Ask({ open, title, gameId, code, body, leaveLabel, onLeave, onClose }: { open: boolean; title: string; gameId: string; code: string; body: string; leaveLabel: string; onLeave(): Promise<void>; onClose(): void }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const meta = getGame(gameId)?.meta;
  return (
    <Modal open={open} onClose={onClose} title={title}>
      {meta && (
        <div className="flex items-center gap-4 rounded-2xl border-2 border-rule p-3">
          <GameThumb meta={meta} className="size-16" />
          <div><p className="font-display text-xl font-extrabold leading-tight">{meta.name}</p><p className="text-sm text-ink-2">Room <b className="tracking-widest">{code}</b></p></div>
        </div>
      )}
      <p className="mt-4 text-ink-2">{body}</p>
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        <Button variant="highlight" onClick={() => { onClose(); navigate(`/r/${code}`); }}>Back to my game</Button>
        <Button variant="danger" loading={busy} onClick={async () => { setBusy(true); await onLeave(); setBusy(false); }}>{leaveLabel}</Button>
      </div>
    </Modal>
  );
}

/** Tried to start something while in another game: go back to it, or leave it right here. */
export function BusyDialog() {
  const busy = useUi((s) => s.busy);
  const setBusy = useUi((s) => s.setBusy);
  const toast = useUi((s) => s.toast);
  const [last, setLast] = useState(busy);
  useEffect(() => { if (busy) setLast(busy); }, [busy]);
  if (!last) return null;
  return (
    <Ask open={!!busy} title="You’re already in a game" gameId={last.gameId} code={last.code} body="You can only play one at a time. Leaving counts as a forfeit in the other game." leaveLabel="Leave it and start this"
      onClose={() => setBusy(null)}
      onLeave={async () => {
        const r = await emit('room:leave');
        if (!r.ok) return toast({ title: r.error, tone: 'bad' });
        useRoom.getState().clear();
        setBusy(null);
        last.retry();
      }} />
  );
}

const AWAY_MS = 30_000;
const AGAIN_MS = 120_000;

/** Wandered off mid-game? After 30 seconds, ask: still playing, or leaving? */
export function AwayReminder() {
  const { data: me } = useMe();
  const { pathname } = useLocation();
  const snap = useRoom((s) => s.snap);
  const toast = useUi((s) => s.toast);
  const mine = snap?.players.find((p) => p.id === me?.id);
  const away = !!snap && snap.status === 'playing' && !!mine && !mine.spectator && pathname !== `/r/${snap.code}`;
  const [open, setOpen] = useState(false);
  const [wait, setWait] = useState(AWAY_MS);
  useEffect(() => {
    if (!away) {
      setOpen(false);
      setWait(AWAY_MS);
      return;
    }
    if (open) return;
    const t = setTimeout(() => setOpen(true), wait);
    return () => clearTimeout(t);
  }, [away, open, wait]);
  if (!snap) return null;
  const others = snap.players.some((p) => p.id !== me?.id && !p.isBot && !p.spectator);
  return (
    <Ask open={open && away && !snap.closesAt} title="Your game is still on" gameId={snap.gameId} code={snap.code} body={others ? 'The others are waiting for you. Jump back in, or leave so they can carry on.' : 'It’s waiting where you left it. Jump back in, or leave it for good.'} leaveLabel="Leave the game"
      onClose={() => { setOpen(false); setWait(AGAIN_MS); }}
      onLeave={async () => {
        const r = await emit('room:leave');
        if (!r.ok) return toast({ title: r.error, tone: 'bad' });
        useRoom.getState().clear();
        toast({ title: 'You left the game', tone: 'info' });
      }} />
  );
}
