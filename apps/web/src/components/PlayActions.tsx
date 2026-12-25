import { useState } from 'react';
import clsx from 'clsx';
import { useNavigate } from 'react-router-dom';
import { getGame, listGameMeta, roomCodeSchema } from '@recess/shared';
import { emit } from '@/lib/socket';
import { useLobbies } from '@/lib/queries';
import { useUi } from '@/stores/ui';
import { GameThumb } from './GameCover';
import { useFindOpponent, useJoinLobby } from './OpponentSearch';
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
  const friendsOnly = !!getGame(gameId)?.meta.privateOnly;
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
        <PrivacyPick isPrivate={isPrivate || friendsOnly} onPick={setPrivate} friendsOnly={friendsOnly} />
        <Button size="lg" variant="highlight" className="w-full" loading={busy} onClick={() => void create(gameId, isPrivate || friendsOnly)}>
          Create {getGame(gameId)?.meta.name} room
        </Button>
      </div>
    </Modal>
  );
}

/** Who can come in: people with the code, or anyone. */
export function PrivacyPick({ isPrivate, onPick, friendsOnly, disabled }: { isPrivate: boolean | null; onPick(v: boolean): void; friendsOnly?: boolean; disabled?: boolean }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who can join">
        {([[true, 'Private', 'Only people with the code'], [false, 'Public', 'Anyone can join']] as const).map(([v, name, note]) => (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={isPrivate === v}
            aria-label={`${name}: ${note}`}
            disabled={disabled || (friendsOnly && !v)}
            onClick={() => onPick(v)}
            className={clsx('rounded-xl border-2 px-3 py-2 text-left transition disabled:cursor-default', isPrivate === v ? 'border-[var(--edge)] bg-hi text-hi-ink' : 'border-rule bg-paper-2 enabled:hover:border-ink disabled:opacity-50')}
          >
            <span className="block font-bold leading-tight">{name}</span>
            <span className="block text-sm leading-tight">{note}</span>
          </button>
        ))}
      </div>
      {friendsOnly && <p className="mt-1.5 text-sm text-ink-3">This game is always private, because players write their own questions.</p>}
    </div>
  );
}

export function QuickPlayModal({ open, onClose }: { open: boolean; onClose(): void }) {
  const { find, busy } = useFindOpponent();
  const { join, busy: joining } = useJoinLobby();
  const [lobby, setLobby] = useState(false);
  const waiting = useLobbies(open);
  const games = listGameMeta().filter((g) => (lobby ? !g.privateOnly : g.minPlayers <= 2));
  return (
    <Modal open={open} onClose={onClose} title="Quick play">
      <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-paper-3 p-1" role="radiogroup" aria-label="How to play">
        {([[false, 'One on one'], [true, 'Public lobby']] as const).map(([v, name]) => (
          <button key={name} role="radio" aria-checked={lobby === v} onClick={() => setLobby(v)} className={clsx('h-11 rounded-xl font-bold', lobby === v ? 'bg-hi text-hi-ink' : 'text-ink-2 hover:text-ink')}>{name}</button>
        ))}
      </div>
      <p className="mb-3 text-ink-2">{lobby ? 'Pick a game and sit down with whoever’s there. If there’s no table yet, you open one.' : 'Pick a game and we’ll look for one opponent. If nobody’s around, play a bot or try a lobby.'}</p>
      <div className="space-y-2">
        {games.map((g) => {
          const on = busy === g.id || joining === g.id;
          const n = waiting.count(g.id);
          return (
            <button key={g.id} disabled={!!busy || !!joining} aria-busy={on} onClick={() => void (lobby ? join(g.id) : find(g.id)).then(onClose)} className="flex w-full items-center gap-3 rounded-xl border-2 border-rule bg-paper-2 px-2.5 py-2 text-left font-semibold hover:border-ink">
              <GameThumb meta={g} className="size-11" />
              <span className="flex-1">{g.name}</span>
              {on ? <Spinner className="size-4" /> : <span className={clsx('text-sm', lobby && n ? 'font-bold text-good' : 'font-normal text-ink-3')}>{lobby ? (n ? `${n} waiting` : 'New table') : g.privateOnly ? 'bots only' : `~${g.avgMinutes} min`}</span>}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
