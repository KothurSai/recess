import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getGame, listGameMeta, roomCodeSchema } from '@recess/shared';
import { emit } from '@/lib/socket';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';
import { Button, Input, Modal, Spinner } from './ui';

export function useCreateRoom() {
  const navigate = useNavigate();
  const toast = useUi((s) => s.toast);
  const [busy, setBusy] = useState(false);
  return {
    busy,
    async create(gameId: string, isPrivate = true) {
      setBusy(true);
      const r = await emit<{ code: string }>('room:create', { gameId, isPrivate });
      setBusy(false);
      if (r.ok) navigate(`/r/${r.data!.code}`);
      else toast({ title: r.error, tone: 'bad' });
    },
  };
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
    <Modal open={open} onClose={onClose} title="Create a room">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {listGameMeta().map((g) => (
            <button key={g.id} onClick={() => setGameId(g.id)} aria-pressed={gameId === g.id} className={`rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold ${gameId === g.id ? 'border-ink bg-hi text-hi-ink' : 'border-rule bg-paper-2'}`}>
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
  const queue = useRoom((s) => s.queue);
  const toast = useUi((s) => s.toast);
  const [joining, setJoining] = useState<string | null>(null);
  const join = async (gameId: string) => {
    setJoining(gameId);
    const r = await emit<{ matched: string | null }>('queue:join', { gameId });
    setJoining(null);
    if (!r.ok) toast({ title: r.error, tone: 'bad' });
  };
  const cancel = async () => {
    await emit('queue:leave');
    useRoom.getState().setQueue(null);
  };
  return (
    <Modal open={open} onClose={() => (queue ? void cancel().then(onClose) : onClose())} title={queue ? 'Finding an opponent…' : 'Quick play'}>
      {queue ? (
        <div className="space-y-5 text-center">
          <Spinner className="mx-auto size-8" />
          <p className="text-lg">
            Looking for someone to play <strong>{getGame(queue.gameId)?.meta.name}</strong>
          </p>
          <p className="text-sm text-ink-3">We’ll drop you straight into the game when someone joins. Keep this page open.</p>
          <Button variant="secondary" onClick={() => void cancel()}>Stop searching</Button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="mb-3 text-ink-2">Pick a game and we’ll pair you with the next player looking for one.</p>
          {listGameMeta().map((g) => (
            <button key={g.id} disabled={!!joining} aria-busy={joining === g.id} className="flex w-full items-center justify-between rounded-xl border-2 border-rule bg-paper-2 px-4 py-3 text-left font-semibold hover:border-ink">
              {g.name}
              {joining === g.id ? <Spinner className="size-4" /> : <span className="text-sm font-normal text-ink-3">~{g.avgMinutes} min</span>}
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
