import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listGameMeta } from '@recess/shared';
import { emit } from '@/lib/socket';
import { useUi } from '@/stores/ui';
import { GameThumb } from './GameCover';
import { Modal, Spinner } from './ui';

/** Pick a game, and a friend gets an invitation to a private room for it. */
export function ChallengeModal({ friend, onClose }: { friend: { id: string; displayName: string } | null; onClose(): void }) {
  const navigate = useNavigate();
  const toast = useUi((s) => s.toast);
  const [busy, setBusy] = useState<string | null>(null);
  const games = useMemo(() => listGameMeta().filter((g) => g.minPlayers <= 2).sort((a, b) => a.name.localeCompare(b.name)), []);
  const go = async (gameId: string) => {
    setBusy(gameId);
    const room = await emit<{ code: string }>('room:create', { gameId, isPrivate: true });
    if (room.ok) {
      const inv = await emit('room:invite', { userId: friend!.id });
      if (!inv.ok) toast({ title: inv.error, body: 'The room is open. Share its code instead.', tone: 'bad' });
      onClose();
      navigate(`/r/${room.data!.code}`);
    } else if (room.busy) {
      onClose();
      useUi.getState().setBusy({ ...room.busy, retry: () => void go(gameId) });
    } else toast({ title: room.error, tone: 'bad' });
    setBusy(null);
  };
  return (
    <Modal open={!!friend} onClose={onClose} title={`Challenge ${friend?.displayName ?? ''}`}>
      <ul className="space-y-2">
        {games.map((g) => (
          <li key={g.id}>
            <button disabled={!!busy} aria-busy={busy === g.id} onClick={() => void go(g.id)} className="flex w-full items-center gap-3 rounded-xl border-2 border-rule bg-paper-2 px-2.5 py-2 text-left font-semibold hover:border-ink">
              <GameThumb meta={g} className="size-11" />
              <span className="flex-1">{g.name}</span>
              {busy === g.id ? <Spinner className="size-4" /> : <span className="text-sm font-normal text-ink-3">~{g.avgMinutes} min</span>}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
