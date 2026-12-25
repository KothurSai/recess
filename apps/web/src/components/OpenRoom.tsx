import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getGame } from '@recess/shared';
import { emit } from '@/lib/socket';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';
import { GameThumb } from './GameCover';
import { Button, Countdown, Modal } from './ui';

/** Leave whatever room you're in, from anywhere. */
function useLeave() {
  const toast = useUi((s) => s.toast);
  const [leaving, setLeaving] = useState(false);
  const leave = async () => {
    setLeaving(true);
    const r = await emit('room:leave');
    setLeaving(false);
    if (!r.ok) return toast({ title: r.error, tone: 'bad' });
    useRoom.getState().clear();
    toast({ title: 'You left the room', tone: 'info' });
  };
  return { leave, leaving };
}

/** On every page but the room itself: go back to it, or leave it right here. */
export function OpenRoom() {
  const navigate = useNavigate();
  const { data: me } = useMe();
  const snap = useRoom((s) => s.snap);
  const { leave, leaving } = useLeave();
  const meta = snap && getGame(snap.gameId)?.meta;
  if (!snap || !meta) return null;
  const mine = snap.players.find((p) => p.id === me?.id);
  const playing = snap.status === 'playing' && !!mine && !mine.spectator;
  return (
    <section aria-label="Your open room" className="mb-6 flex flex-col gap-3 rounded-2xl border-2 border-[var(--edge)] bg-hi p-3 text-hi-ink sm:flex-row sm:items-center sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <GameThumb meta={meta} className="size-12 shrink-0" />
        <div className="min-w-0">
          <p className="font-bold">{playing ? 'Your game is still on' : 'Your room is still open'}</p>
          <p className="truncate text-sm">{meta.name}, room <b className="tracking-widest">{snap.code}</b></p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <Button variant="primary" onClick={() => navigate(`/r/${snap.code}`)}>{playing ? 'Back to game' : 'Back to room'}</Button>
        <Button variant="danger" loading={leaving} onClick={leave}>{playing ? 'Leave and forfeit' : 'Leave'}</Button>
      </div>
    </section>
  );
}

/** A minute before a quiet room closes: anyone in it can keep it open. */
export function IdleNotice() {
  const closesAt = useRoom((s) => s.snap?.closesAt ?? null);
  const code = useRoom((s) => s.snap?.code);
  const toast = useUi((s) => s.toast);
  const { leave, leaving } = useLeave();
  const stay = async () => {
    const r = await emit('room:stay');
    if (!r.ok) toast({ title: r.error, tone: 'bad' });
  };
  return (
    <Modal open={!!closesAt} onClose={stay} title="Still there?">
      <p className="text-ink-2">Nothing has happened in room <b className="tracking-widest text-ink">{code}</b> for a while, so it’s about to close.</p>
      {closesAt && <div className="mt-4"><Countdown deadline={closesAt} total={60} /></div>}
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
        <Button variant="highlight" onClick={stay}>Keep it open</Button>
        <Button variant="danger" loading={leaving} onClick={leave}>Leave the room</Button>
      </div>
    </Modal>
  );
}
