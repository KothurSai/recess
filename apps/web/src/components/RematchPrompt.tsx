import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getGame } from '@recess/shared';
import { emit } from '@/lib/socket';
import { play } from '@/lib/sound';
import { useMe } from '@/stores/auth';
import { useMoments } from '@/stores/moments';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';
import { Avatar, Button, Modal } from './ui';
import { CoinIcon } from './Coins';

/** Someone you just played wants another go: ask, wherever you are on the site. */
export function RematchPrompt() {
  const snap = useRoom((s) => s.snap);
  const { data: user } = useMe();
  const hold = useMoments((s) => s.hold);
  const toast = useUi((s) => s.toast);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState('');
  const [busy, setBusy] = useState(false);
  const me = user?.id ?? '';
  const mine = snap?.players.find((p) => p.id === me);
  const askers = snap?.status === 'finished' && mine && !mine.spectator && !snap.rematchVotes.includes(me) && !snap.rematchDeclined?.includes(me) ? snap.players.filter((p) => p.id !== me && !p.isBot && snap.rematchVotes.includes(p.id)) : [];
  const key = askers.length ? `${snap!.code}:${askers.map((p) => p.id).join()}` : '';
  // Asking again later brings the question back.
  useEffect(() => {
    if (!key) setClosed('');
  }, [key]);
  const open = !!key && key !== closed && !hold;
  useEffect(() => {
    if (open) play('turn');
  }, [open]);
  const answer = async (yes: boolean) => {
    setBusy(true);
    const r = await emit('room:rematch', yes ? { vote: true } : { vote: false, decline: true });
    setBusy(false);
    if (!r.ok) toast({ title: r.error, tone: 'bad' });
    setClosed(key);
    if (yes && r.ok && snap && pathname !== `/r/${snap.code}`) navigate(`/r/${snap.code}`);
  };
  const who = askers[0];
  return (
    <Modal open={open} onClose={() => setClosed(key)} title="Rematch?">
      {who && (
        <>
          <div className="flex items-center gap-4">
            <Avatar avatar={who.avatar} size={64} frame={who.cosmetics?.frame} />
            <p className="text-lg"><b>{askers.map((p) => p.displayName).join(' and ')}</b> want{askers.length === 1 ? 's' : ''} to play {getGame(snap!.gameId)?.meta.name} again.</p>
          </div>
          {snap!.stake > 0 && <p className="mt-3 flex items-center gap-2 font-semibold"><CoinIcon size={20} /> Same stake: {snap!.stake} coins each.</p>}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button size="lg" variant="highlight" loading={busy} onClick={() => void answer(true)}>Accept</Button>
            <Button size="lg" variant="secondary" disabled={busy} onClick={() => void answer(false)}>Decline</Button>
          </div>
        </>
      )}
    </Modal>
  );
}
