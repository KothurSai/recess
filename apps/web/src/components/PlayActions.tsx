import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getGame, listGameMeta, roomCodeSchema } from '@recess/shared';
import { emit } from '@/lib/socket';
import { useUi } from '@/stores/ui';
import { GameThumb } from './GameCover';
import { useFindOpponent } from './OpponentSearch';
import { Button, Input, Modal, Spinner } from './ui';

export function useCreateRoom() {
  const navigate = useNavigate();
  const toast = useUi((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const create = async (gameId: string, isPrivate = true, config?: Record<string, unknown>): Promise<void> => {
    setBusy(true);
    const r = await emit<{ code: string }>('room:create', { gameId, isPrivate, ...(config ? { config } : {}) });
    setBusy(false);
    if (r.ok) navigate(`/r/${r.data!.code}`);
    else if (r.busy) useUi.getState().setBusy({ ...r.busy, retry: () => void create(gameId, isPrivate, config) });
    else toast({ title: r.error, tone: 'bad' });
  };
  return { busy, create };
}

export function JoinRoomModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Modal open={open} onClose={onClose} title="Join a room">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const p = roomCodeSchema.safeParse(code);
          if (!p.success) return setErr('Room codes are 6 letters and numbers, like K7QXRM');
          onClose();
          navigate(`/r/${p.data}`);
        }}
      >
        <Input
          value={code}
          onChange={(e) => {
            setErr(null);
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
          }}
          placeholder="ROOM CODE"
          aria-label="Room code"
          invalid={!!err}
          className="!h-16 text-center font-display !text-3xl font-extrabold tracking-[0.3em]"
          autoCapitalize="characters"
          autoComplete="off"
        />
        {err && <p className="text-sm text-bad">{err}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={code.length !== 6}>
          Join room
        </Button>
      </form>
    </Modal>
  );
}

export function CreateRoomModal({ open, onClose, initial }: { open: boolean; onClose(): void; initial?: string }) {
  const { create, busy } = useCreateRoom();
  const [gameId, setGameId] = useState(initial ?? 'hand-cricket');
  const [isPrivate, setPrivate] = useState(true);
  return (
    <Modal open={open} onClose={onClose} title="Create a room" wide>
      <div className="space-y-4">
        <div className="-mx-1 grid max-h-[52dvh] grid-cols-2 gap-2 overflow-y-auto px-1 py-0.5 sm:grid-cols-3">
          {listGameMeta().map((g) => (
            <button key={g.id} onClick={() => setGameId(g.id)} aria-pressed={gameId === g.id} className={`flex items-center gap-2.5 rounded-xl border-2 p-1.5 text-left text-sm font-semibold leading-tight ${gameId === g.id ? 'border-[var(--edge)] bg-hi text-hi-ink' : 'border-rule bg-paper-2 hover:border-ink'}`}>
              <GameThumb meta={g} className="size-10" />
              {g.name}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" checked={!isPrivate} onChange={(e) => setPrivate(!e.target.checked)} className="size-4 accent-[var(--ink)]" />
          List publicly so anyone can join
        </label>
        <Button size="lg" variant="highlight" className="w-full" loading={busy} onClick={() => void create(gameId, isPrivate)}>
          Create {getGame(gameId)?.meta.name} room
        </Button>
      </div>
    </Modal>
  );
}

export function QuickPlayModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const { find, busy } = useFindOpponent();
  return (
    <Modal open={open} onClose={onClose} title="Quick play">
      <p className="mb-3 text-ink-2">Pick a game. We’ll look for a real opponent first, and offer you a bot if nobody’s around.</p>
      <div className="space-y-2">
        {listGameMeta().map((g) => (
          <button key={g.id} disabled={!!busy} aria-busy={busy === g.id} onClick={() => void find(g.id).then(onClose)} className="flex w-full items-center gap-3 rounded-xl border-2 border-rule bg-paper-2 px-2.5 py-2 text-left font-semibold hover:border-ink">
            <GameThumb meta={g} className="size-11" />
            <span className="flex-1">{g.name}</span>
            {busy === g.id ? <Spinner className="size-4" /> : <span className="text-sm font-normal text-ink-3">{g.privateOnly ? 'bots only' : `~${g.avgMinutes} min`}</span>}
          </button>
        ))}
      </div>
    </Modal>
  );
}
