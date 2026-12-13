import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { getGame, roomCodeSchema, type RoomPlayer, type RoomSnapshot } from '@recess/shared';
import { Avatar, Button, Empty, Input, Modal, Spinner } from '@/components/ui';
import { Doodle, accentClass } from '@/components/Doodle';
import { GuestForm } from '@/components/GuestForm';
import { BOARDS, SettingsForm } from '@/games/registry';
import { TEAM_LABEL } from '@/games/common';
import { api } from '@/lib/api';
import { useFriends } from '@/lib/queries';
import { emit } from '@/lib/socket';
import { play } from '@/lib/sound';
import { useMe } from '@/stores/auth';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';

export default function Room() {
  const { code: raw = '' } = useParams();
  const code = raw.toUpperCase();
  const { data: user, isLoading } = useMe();
  const valid = roomCodeSchema.safeParse(code).success;

  if (!valid) return <Empty title="That room code doesn’t look right" action={<Link className="font-semibold underline" to="/home">Back home</Link>}>Room codes are 6 letters and numbers, like K7QXRM.</Empty>;
  if (isLoading) return <Center><Spinner /></Center>;
  if (!user)
    return (
      <div className="mx-auto max-w-md space-y-6 py-6">
        <div>
          <p className="text-ink-2">You’ve been invited to room</p>
          <h1 className="font-display text-5xl font-extrabold tracking-widest">{code}</h1>
        </div>
        <GuestForm cta="Join the game" />
        <p className="text-sm text-ink-2">
          Have an account? <Link to={`/login?next=/r/${code}`} className="font-semibold underline">Sign in</Link> to keep your stats.
        </p>
      </div>
    );
  return <RoomInner code={code} me={user.id} />;
}

const Center = ({ children }: { children: React.ReactNode }) => <div className="grid min-h-[50vh] place-items-center text-ink-3">{children}</div>;

function RoomInner({ code, me }: { code: string; me: string }) {
  const navigate = useNavigate();
  const snap = useRoom((s) => (s.snap?.code === code ? s.snap : null));
  const connected = useRoom((s) => s.connected);
  const [error, setError] = useState<string | null>(null);
  const joined = useRef(false);

  useEffect(() => {
    if (!connected || joined.current) return;
    joined.current = true;
    void emit('room:join', { code }).then((r) => {
      if (!r.ok) setError(r.error);
      else play('join');
    });
  }, [connected, code]);
  // A reconnect re-runs the join so refreshes / network drops land back in the room.
  useEffect(() => {
    if (!connected) joined.current = false;
  }, [connected]);

  if (error)
    return (
      <Empty title={error} action={<Button onClick={() => navigate('/home')}>Back home</Button>}>
        Ask your friend for a fresh code, or start your own room.
      </Empty>
    );
  if (!snap) return <Center><span className="flex items-center gap-3"><Spinner /> Joining room {code}…</span></Center>;
  return <RoomView snap={snap} me={me} />;
}

function RoomView({ snap, me }: { snap: RoomSnapshot; me: string }) {
  const navigate = useNavigate();
  const mod = getGame(snap.gameId)!;
  const connected = useRoom((s) => s.connected);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const { sound, setSound } = useUi();
  const meP = snap.players.find((p) => p.id === me);
  const isHost = snap.hostId === me;
  const inGame = snap.status === 'playing' && meP && !meP.spectator;

  // Turn notification sound.
  const wasMine = useRef(false);
  useEffect(() => {
    const mine = snap.activePlayers.includes(me);
    if (mine && !wasMine.current && snap.status === 'playing') play('turn');
    wasMine.current = mine;
  }, [snap.activePlayers, snap.status, me]);

  // Warn before closing the tab mid-game.
  useEffect(() => {
    if (!inGame) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [inGame]);

  const leave = async () => {
    await emit('room:leave');
    useRoom.getState().clear();
    navigate('/home');
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={clsx('size-12 shrink-0 rounded-xl p-1.5 text-ink', accentClass[mod.meta.accent])}>
            <Doodle gameId={mod.meta.id} className="text-[#1e2b5c]" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold leading-tight sm:text-3xl">{mod.meta.name}</h1>
            <p className="flex items-center gap-2 text-sm text-ink-2">
              Room <span className="font-bold tracking-widest text-ink">{snap.code}</span>
              <span className={clsx('inline-flex items-center gap-1', connected ? 'text-good' : 'text-bad')}>
                <span className={clsx('size-2 rounded-full', connected ? 'bg-good' : 'animate-pulse bg-bad')} />
                {connected ? 'Connected' : 'Reconnecting…'}
              </span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <IconBtn label="How to play" onClick={() => setRulesOpen(true)}>?</IconBtn>
          <IconBtn label={sound ? 'Mute sounds' : 'Unmute sounds'} onClick={() => setSound(!sound)}>{sound ? '🔊' : '🔇'}</IconBtn>
          <IconBtn label="Open chat" onClick={() => setChatOpen(true)} className="xl:hidden">💬</IconBtn>
          <Button variant="ghost" size="sm" onClick={() => (inGame ? setLeaveOpen(true) : void leave())}>Leave</Button>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <section className="min-w-0 rounded-3xl border-2 border-ink/15 bg-paper/80 p-4 sm:p-6" aria-label="Game">
          {snap.status === 'lobby' && <Lobby snap={snap} me={me} isHost={isHost} />}
          {snap.status !== 'lobby' && snap.game !== null && <Game snap={snap} me={me} />}
          {snap.status === 'finished' && <Results snap={snap} me={me} isHost={isHost} />}
        </section>
        <aside className="hidden xl:block">
          <Chat snap={snap} me={me} />
        </aside>
      </div>

      <Modal open={chatOpen} onClose={() => setChatOpen(false)} title="Room chat">
        <Chat snap={snap} me={me} />
      </Modal>
      <Modal open={rulesOpen} onClose={() => setRulesOpen(false)} title={`How to play ${mod.meta.name}`}>
        <ol className="list-decimal space-y-2 pl-5 text-ink-2">{mod.meta.rules.map((r) => <li key={r}>{r}</li>)}</ol>
      </Modal>
      <Modal open={leaveOpen} onClose={() => setLeaveOpen(false)} title="Leave this game?">
        <p className="text-ink-2">The game is still going. If you leave now it counts as a forfeit.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setLeaveOpen(false)}>Keep playing</Button>
          <Button variant="danger" onClick={() => void leave()}>Forfeit and leave</Button>
        </div>
      </Modal>
    </div>
  );
}

const IconBtn = ({ label, onClick, children, className }: { label: string; onClick(): void; children: React.ReactNode; className?: string }) => (
  <button onClick={onClick} aria-label={label} title={label} className={clsx('grid size-10 place-items-center rounded-xl text-lg font-bold text-ink-2 hover:bg-ink/5 hover:text-ink', className)}>
    {children}
  </button>
);

function Game({ snap, me }: { snap: RoomSnapshot; me: string }) {
  const Board = BOARDS[snap.gameId];
  const act = useRoom((s) => s.act);
  const pending = useRoom((s) => s.pending);
  const meP = snap.players.find((p) => p.id === me);
  const isPlayer = !!meP && !meP.spectator;
  if (!Board) return <p>This game can’t be displayed.</p>;
  return (
    <div className={clsx(snap.status === 'finished' && 'pointer-events-none opacity-60')}>
      {!isPlayer && snap.status === 'playing' && <p className="mb-4 rounded-xl bg-paper-3 px-4 py-2 text-sm text-ink-2">You’re watching. You’ll be in the next game.</p>}
      <Suspense fallback={<Center><Spinner /></Center>}>
        <Board game={snap.game as never} snap={snap} me={me} isPlayer={isPlayer} act={act} pending={pending} />
      </Suspense>
    </div>
  );
}

// ── Lobby ──────────────────────────────────────────────────────────────────

function Lobby({ snap, me, isHost }: { snap: RoomSnapshot; me: string; isHost: boolean }) {
  const mod = getGame(snap.gameId)!;
  const toast = useUi((s) => s.toast);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const players = snap.players.filter((p) => !p.spectator);
  const meP = players.find((p) => p.id === me);
  const notReady = players.filter((p) => p.id !== snap.hostId && !p.ready);
  const enough = players.length >= mod.meta.minPlayers;
  const link = `${window.location.origin}/r/${snap.code}`;

  const run = async (ev: Parameters<typeof emit>[0], payload?: unknown) => {
    const r = await emit(ev, payload as never);
    if (!r.ok) toast({ title: r.error, tone: 'bad' });
    return r.ok;
  };
  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `${what} copied`, tone: 'good' });
    } catch {
      toast({ title: `Copy failed — ${text}` });
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: `Play ${mod.meta.name} on RECESS`, text: `Join my room ${snap.code}`, url: link });
        return;
      } catch {
        /* cancelled */
      }
    }
    void copy(link, 'Invite link');
  };

  return (
    <div className="grid gap-8 2xl:grid-cols-[1fr_minmax(0,22rem)]">
      <div className="space-y-6">
        <div className="rounded-2xl bg-hi p-5 text-hi-ink">
          <p className="text-sm font-semibold">Share this code with your friends</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <button onClick={() => void copy(snap.code, 'Room code')} className="font-display text-5xl font-extrabold tracking-[0.15em]" aria-label={`Room code ${snap.code.split('').join(' ')}, click to copy`}>
              {snap.code}
            </button>
            <div className="flex gap-2">
              <Button size="sm" variant="primary" onClick={() => void share()}>Share invite link</Button>
              <Button size="sm" variant="secondary" onClick={() => setInviteOpen(true)}>Invite friends</Button>
            </div>
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-display text-xl font-bold">Players</h2>
            <span className="text-sm text-ink-3">{players.length} of {mod.meta.maxPlayers} (min {mod.meta.minPlayers})</span>
          </div>
          {mod.meta.teams && players.length >= 2 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[0, 1].map((t) => (
                <div key={t} className="rounded-2xl border-2 border-rule p-3">
                  <p className="mb-2 font-semibold">{TEAM_LABEL[t]}</p>
                  <PlayerList players={players.filter((p) => (p.team ?? 0) === t)} snap={snap} me={me} isHost={isHost} onTeam={(id) => void run('room:team', { playerId: id, team: (1 - t) as 0 | 1 })} />
                </div>
              ))}
            </div>
          ) : (
            <PlayerList players={players} snap={snap} me={me} isHost={isHost} />
          )}
          {snap.players.some((p) => p.spectator) && <p className="mt-2 text-sm text-ink-3">Watching: {snap.players.filter((p) => p.spectator).map((p) => p.displayName).join(', ')}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isHost ? (
            <>
              <Button
                size="lg"
                variant="highlight"
                loading={starting}
                disabled={!enough || notReady.length > 0}
                onClick={async () => {
                  setStarting(true);
                  await run('room:start');
                  setStarting(false);
                }}
              >
                Start game
              </Button>
              <p className="text-sm text-ink-2">
                {!enough ? `Waiting for ${mod.meta.minPlayers - players.length} more player${mod.meta.minPlayers - players.length > 1 ? 's' : ''}` : notReady.length ? `Waiting for ${notReady.map((p) => p.displayName).join(', ')} to get ready` : 'Everyone’s ready!'}
              </p>
            </>
          ) : meP ? (
            <>
              <Button size="lg" variant={meP.ready ? 'secondary' : 'highlight'} onClick={() => void run('room:ready', { ready: !meP.ready })}>
                {meP.ready ? 'Not ready' : 'I’m ready'}
              </Button>
              <p className="text-sm text-ink-2">The host starts the game once everyone is ready.</p>
            </>
          ) : null}
        </div>
      </div>

      <div className="space-y-5">
        {isHost && <GamePicker current={snap.gameId} onPick={(id) => void run('room:game', { gameId: id })} players={players.length} />}
        <div className="rounded-2xl border-2 border-rule p-4">
          <h2 className="mb-3 font-display text-lg font-bold">Settings</h2>
          <SettingsForm gameId={snap.gameId} config={snap.config as Record<string, unknown>} editable={isHost} onChange={(c) => void run('room:config', { config: c })} />
          {!isHost && <p className="mt-3 text-sm text-ink-3">Only the host can change settings.</p>}
        </div>
      </div>
      <InviteFriends open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </div>
  );
}

function PlayerList({ players, snap, me, isHost, onTeam }: { players: RoomPlayer[]; snap: RoomSnapshot; me: string; isHost: boolean; onTeam?(id: string): void }) {
  const toast = useUi((s) => s.toast);
  const [reportFor, setReportFor] = useState<RoomPlayer | null>(null);
  return (
    <>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {players.map((p) => (
            <motion.li key={p.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-3 rounded-xl bg-paper-2 px-3 py-2">
              <Avatar avatar={p.avatar} size={36} online={p.connected} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {p.displayName}
                  {p.id === me && <span className="font-normal text-ink-3"> (you)</span>}
                </p>
                <p className="text-xs text-ink-3">{p.id === snap.hostId ? 'Host' : p.isGuest ? 'Guest' : `@${p.username}`}</p>
              </div>
              {p.id !== snap.hostId && (
                <span className={clsx('rounded-full px-2.5 py-0.5 text-xs font-bold', p.ready ? 'bg-good/15 text-good' : 'bg-ink/5 text-ink-3')}>{p.ready ? 'Ready' : 'Not ready'}</span>
              )}
              {(isHost || p.id === me) && onTeam && (
                <button onClick={() => onTeam(p.id)} className="text-xs font-semibold text-ink-2 underline" aria-label={`Switch ${p.displayName} to the other team`}>
                  Switch
                </button>
              )}
              {isHost && p.id !== me && (
                <details className="relative">
                  <summary className="cursor-pointer list-none rounded-lg px-2 py-1 text-ink-3 hover:bg-ink/5" aria-label={`Options for ${p.displayName}`}>⋯</summary>
                  <div className="absolute right-0 z-10 mt-1 w-44 rounded-xl border-2 border-rule bg-paper-2 p-1 shadow-ink">
                    <MenuItem onClick={() => void emit('room:transfer-host', { playerId: p.id })}>Make host</MenuItem>
                    <MenuItem onClick={() => void emit('room:kick', { playerId: p.id }).then((r) => !r.ok && toast({ title: r.error, tone: 'bad' }))}>Remove from room</MenuItem>
                    <MenuItem onClick={() => setReportFor(p)}>Report</MenuItem>
                  </div>
                </details>
              )}
              {!isHost && p.id !== me && (
                <button onClick={() => setReportFor(p)} className="text-xs text-ink-3 hover:text-bad" aria-label={`Report ${p.displayName}`}>
                  Report
                </button>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <ReportModal player={reportFor} code={snap.code} onClose={() => setReportFor(null)} />
    </>
  );
}

const MenuItem = ({ onClick, children }: { onClick(): void; children: React.ReactNode }) => (
  <button onClick={onClick} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-ink/5">
    {children}
  </button>
);

export function ReportModal({ player, code, onClose }: { player: { id: string; displayName: string } | null; code?: string; onClose(): void }) {
  const [reason, setReason] = useState('abuse');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useUi((s) => s.toast);
  return (
    <Modal open={!!player} onClose={onClose} title={`Report ${player?.displayName ?? ''}`}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api('/api/reports', { body: { userId: player!.id, reason, details, roomCode: code } });
            toast({ title: 'Report sent. Thanks for keeping RECESS friendly.', tone: 'good' });
            onClose();
          } catch (err) {
            toast({ title: (err as Error).message, tone: 'bad' });
          } finally {
            setBusy(false);
          }
        }}
      >
        <select value={reason} onChange={(e) => setReason(e.target.value)} className="h-11 w-full rounded-xl border-2 border-rule bg-paper-2 px-3" aria-label="Reason">
          <option value="abuse">Abusive chat or behaviour</option>
          <option value="cheating">Cheating</option>
          <option value="spam">Spam</option>
          <option value="inappropriate-name">Inappropriate name</option>
          <option value="other">Something else</option>
        </select>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3} placeholder="What happened? (optional)" className="w-full rounded-xl border-2 border-rule bg-paper-2 p-3" aria-label="Details" />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy}>Send report</Button>
        </div>
      </form>
    </Modal>
  );
}

function GamePicker({ current, onPick, players }: { current: string; onPick(id: string): void; players: number }) {
  const games = useMemo(() => ['hand-cricket', 'name-place-animal-thing', 'tic-tac-toe', 'dots-and-boxes', 'sos', 'rock-paper-scissors', 'dumb-charades', 'word-chain'].map((id) => getGame(id)!.meta), []);
  return (
    <div className="rounded-2xl border-2 border-rule p-4">
      <label className="mb-2 block font-display text-lg font-bold" htmlFor="game-pick">Game</label>
      <select id="game-pick" value={current} onChange={(e) => onPick(e.target.value)} className="h-11 w-full rounded-xl border-2 border-rule bg-paper-2 px-3 font-semibold">
        {games.map((g) => (
          <option key={g.id} value={g.id} disabled={players > g.maxPlayers}>
            {g.name} ({g.minPlayers === g.maxPlayers ? g.minPlayers : `${g.minPlayers}–${g.maxPlayers}`} players)
          </option>
        ))}
      </select>
    </div>
  );
}

function InviteFriends({ open, onClose }: { open: boolean; onClose(): void }) {
  const { data: user } = useMe();
  const { data: friends, isLoading } = useFriends(open && !!user && !user.isGuest);
  const toast = useUi((s) => s.toast);
  const [sent, setSent] = useState<string[]>([]);
  return (
    <Modal open={open} onClose={onClose} title="Invite friends">
      {user?.isGuest ? (
        <p className="text-ink-2">
          <Link to="/register" className="font-semibold underline">Create a free account</Link> to add friends and invite them in one tap. For now, share the room code or link.
        </p>
      ) : isLoading ? (
        <Spinner />
      ) : !friends?.length ? (
        <p className="text-ink-2">No friends yet. Add them from the <Link to="/friends" className="font-semibold underline">Friends</Link> page, or share the link.</p>
      ) : (
        <ul className="space-y-2">
          {friends.map((f) => (
            <li key={f.id} className="flex items-center gap-3">
              <Avatar avatar={f.avatar} size={36} online={f.online} />
              <span className="flex-1 font-semibold">{f.displayName}</span>
              <Button
                size="sm"
                variant={sent.includes(f.id) ? 'secondary' : 'primary'}
                disabled={sent.includes(f.id)}
                onClick={async () => {
                  const r = await emit('room:invite', { userId: f.id });
                  if (r.ok) setSent((s) => [...s, f.id]);
                  else toast({ title: r.error, tone: 'bad' });
                }}
              >
                {sent.includes(f.id) ? 'Invited' : 'Invite'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

// ── Results ────────────────────────────────────────────────────────────────

function Results({ snap, me, isHost }: { snap: RoomSnapshot; me: string; isHost: boolean }) {
  const o = snap.outcome!;
  const won = o.winners.includes(me);
  const meP = snap.players.find((p) => p.id === me);
  const participant = meP && !meP.spectator;
  const voted = snap.rematchVotes.includes(me);
  const { data: user } = useMe();
  const played = useRef(false);
  useEffect(() => {
    if (played.current) return;
    played.current = true;
    play(o.draw ? 'tap' : won ? 'win' : 'lose');
  }, [o.draw, won]);
  const ranked = Object.entries(o.scores).sort((a, b) => b[1] - a[1]);
  const name = (id: string) => snap.players.find((p) => p.id === id)?.displayName ?? 'Player';
  const eligible = snap.players.filter((p) => !p.spectator && p.connected);
  return (
    <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-6 rounded-3xl bg-paper-2 p-6 shadow-ink" role="status">
      <p className="font-display text-4xl font-extrabold">{o.draw ? 'It’s a draw!' : won ? <span className="hl">You won!</span> : participant ? 'Good game!' : 'Game over'}</p>
      <p className="mt-1 text-lg text-ink-2">{o.summary}</p>
      <ol className="mt-4 space-y-1">
        {ranked.map(([id, score], i) => (
          <li key={id} className="flex items-center gap-3">
            <span className="w-6 font-hand text-2xl font-bold text-ink-3">{i + 1}</span>
            <span className={clsx('flex-1 font-semibold', o.winners.includes(id) && 'text-good')}>{name(id)}</span>
            <span className="font-hand text-2xl font-bold">{score}</span>
          </li>
        ))}
      </ol>
      {user?.isGuest && participant && (
        <p className="mt-4 rounded-xl bg-paper-3 px-4 py-2 text-sm">
          Guest games don’t count towards stats. <Link to="/register" className="font-semibold underline">Create an account</Link> to keep your XP and streaks.
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {participant && (
          <Button size="lg" variant={voted ? 'secondary' : 'highlight'} onClick={() => void emit('room:rematch', { vote: !voted })}>
            {voted ? 'Cancel rematch' : 'Rematch'}
          </Button>
        )}
        {isHost && <Button size="lg" variant="secondary" onClick={() => void emit('room:lobby')}>Change game or settings</Button>}
        <span className="text-sm text-ink-2">
          {snap.rematchVotes.length}/{eligible.length} want a rematch
        </span>
      </div>
    </motion.div>
  );
}

// ── Chat ───────────────────────────────────────────────────────────────────

function Chat({ snap, me }: { snap: RoomSnapshot; me: string }) {
  const chat = useRoom((s) => s.chat);
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const toast = useUi((s) => s.toast);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [chat.length]);
  return (
    <div className="flex h-[28rem] flex-col rounded-3xl border-2 border-rule bg-paper-2">
      <p className="border-b-2 border-rule px-4 py-2.5 font-display font-bold">Chat</p>
      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-4 py-3" aria-live="polite">
        {chat.length === 0 && <p className="text-sm text-ink-3">Say hi to the room.</p>}
        {chat.map((m) =>
          m.from === 'system' ? (
            <p key={m.id} className="text-center text-xs text-ink-3">{m.text}</p>
          ) : (
            <div key={m.id} className={clsx('max-w-[85%]', m.from === me && 'ml-auto text-right')}>
              <p className="text-xs text-ink-3">{m.from === me ? 'You' : m.name}</p>
              <p className={clsx('inline-block rounded-2xl px-3 py-1.5 text-left', m.from === me ? 'bg-hi text-hi-ink' : 'bg-paper-3')}>{m.text}</p>
            </div>
          ),
        )}
      </div>
      <form
        className="flex gap-2 border-t-2 border-rule p-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim()) return;
          const r = await emit('room:chat', { text });
          if (r.ok) setText('');
          else toast({ title: r.error, tone: 'bad' });
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Message" aria-label="Chat message" className="!h-10" />
        <Button size="sm" type="submit" className="h-10">Send</Button>
      </form>
      <span className="sr-only">{snap.code}</span>
    </div>
  );
}
