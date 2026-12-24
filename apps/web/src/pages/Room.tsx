import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';
import { PACKET, REACTIONS, SERVER_RESTARTING, STAKE_OPTIONS, getGame, hasReplay, listGameMeta, roomCodeSchema, shopItem, type RoomPlayer, type RoomSnapshot } from '@recess/shared';
import { BotBadge, Avatar, Button, Empty, Input, Modal, PlayerName, Spinner } from '@/components/ui';
import { GearBanner, gearOf, lookOf } from '@/components/Gear';
import { MoveEffects } from '@/components/MoveEffects';
import { GameCheer } from '@/components/celebrate/GameCheer';
import { SavingFor } from '@/components/SavingFor';
import { AlmostThere, useAlmostThere } from '@/components/AlmostThere';
import { ShareWin } from '@/components/ShareWin';
import { RoomCall } from '@/components/RoomCall';
import { PacketArt } from '@/components/Chakri';
import { Sticker } from '@/components/Sticker';
import { useMoments } from '@/stores/moments';
import { VersusIntro } from '@/components/VersusIntro';
import { reducedMotion, spring } from '@/lib/motion';
import { CoinIcon, CountUp } from '@/components/Coins';
import { Celebration, type CelebrationStyle } from '@/components/Celebration';
import { useWallet } from '@/lib/economy';
import { GameArt, GameCover, GameThumb } from '@/components/GameCover';
import { GuestForm } from '@/components/GuestForm';
import { BOARDS, SettingsForm } from '@/games/registry';
import { TEAM_LABEL } from '@/games/common';
import { api } from '@/lib/api';
import { useFriends } from '@/lib/queries';
import { emit } from '@/lib/socket';
import { play, say } from '@/lib/sound';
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
    let stop = false;
    let tries = 0;
    const join = () =>
      void emit('room:join', { code }).then((r) => {
        if (stop) return;
        if (r.ok) play('join');
        // A new version is being deployed: the room arrives once the old server hands it over.
        else if (r.error === SERVER_RESTARTING && tries++ < 20) setTimeout(() => !stop && join(), 2000);
        else setError(r.error);
      });
    join();
    return () => {
      stop = true;
      joined.current = false;
    };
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
  const { sound, setSound, setBugOpen } = useUi();
  const table = useRef<HTMLElement>(null);
  const gear = snap.status !== 'lobby' ? gearOf(snap, me) : null;
  const theme = lookOf(snap.players.find((p) => p.id === me)?.cosmetics, 'table');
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
    <div className="flex flex-col gap-3 sm:gap-6">
      <header className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <GameThumb meta={mod.meta} className="size-11 sm:size-14" />
          <div className="min-w-0">
            <h1 className="line-clamp-2 font-display text-base font-extrabold leading-tight sm:text-3xl">{mod.meta.name}</h1>
            <p className="flex items-center gap-2 text-sm text-ink-2">
              <span className="hidden sm:inline">Room</span> <span className="font-bold tracking-widest text-ink">{snap.code}</span>
              <span className={clsx('inline-flex items-center gap-1', connected ? 'text-good' : 'text-bad')}>
                <span className={clsx('size-2 rounded-full', connected ? 'bg-good' : 'animate-pulse bg-bad')} />
                <span className={clsx(connected && 'sr-only sm:not-sr-only')}>{connected ? 'Connected' : 'Reconnecting…'}</span>
              </span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center sm:gap-1">
          <RoomCall snap={snap} me={me} />
          <IconBtn label="Report a bug" onClick={() => setBugOpen(true)} className="max-sm:hidden"><Sticker e="🐞" size={24} /></IconBtn>
          <IconBtn label="How to play" onClick={() => setRulesOpen(true)}>?</IconBtn>
          <IconBtn label={sound ? 'Mute sounds' : 'Unmute sounds'} onClick={() => setSound(!sound)}>{sound ? '🔊' : '🔇'}</IconBtn>
          <IconBtn label="Open chat" onClick={() => setChatOpen(true)} className="xl:hidden">💬</IconBtn>
          <Button variant="ghost" size="sm" onClick={() => (inGame ? setLeaveOpen(true) : void leave())}>Leave</Button>
        </div>
      </header>

      <ReactionBar snap={snap} me={me} />
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <section ref={table} className={clsx('relative min-w-0 rounded-3xl border-2 border-[var(--edge)] p-4 shadow-[0_5px_0_var(--edge)] sm:p-6', theme ? `tt tt-${theme}` : 'bg-paper-2/70')} aria-label="Game">
          {/* Your gear hangs across the top of the table; the theme changes the table itself. */}
          <GearBanner look={gear} className={clsx('mb-4 h-12 sm:mb-6', theme ? 'rounded-2xl border-2' : '-mx-4 -mt-4 rounded-t-[22px] sm:-mx-6 sm:-mt-6')} />
          <MoveEffects snap={snap} me={me} table={table} />
          <div className={theme && snap.status !== 'lobby' ? 'tt-mat' : undefined}>
          {snap.stake > 0 && snap.status !== 'lobby' && (
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#fff4c2] px-3 py-1 text-sm font-bold text-[#6b4e05] ring-2 ring-[#e8c15a]">
              <CoinIcon size={16} /> Playing for {snap.stake * snap.players.filter((p) => !p.spectator).length} coins
            </p>
          )}
          {snap.status === 'lobby' && <Lobby snap={snap} me={me} isHost={isHost} />}
          {snap.status !== 'lobby' && snap.game !== null && <Game snap={snap} me={me} />}
          {snap.status === 'finished' && <Results snap={snap} me={me} isHost={isHost} />}
          </div>
          <VersusIntro snap={snap} me={me} />
          <FloatingReactions snap={snap} />
          {snap.starting && (
            <div className="absolute inset-0 z-20 grid place-items-center rounded-3xl bg-paper/80 backdrop-blur-sm">
              <p className="flex items-center gap-3 font-display text-2xl font-bold"><CoinIcon size={28} className="animate-bounce" /> Collecting stakes…</p>
            </div>
          )}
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
  const send = useRoom((s) => s.send);
  const meP = snap.players.find((p) => p.id === me);
  const isPlayer = !!meP && !meP.spectator;
  if (!Board) return <p>This game can’t be displayed.</p>;
  return (
    <div className={clsx(snap.status === 'finished' && 'pointer-events-none opacity-60')}>
      {!isPlayer && snap.status === 'playing' && <p className="mb-4 rounded-xl bg-paper-3 px-4 py-2 text-sm text-ink-2">You’re watching. You’ll be in the next game.</p>}
      <Suspense fallback={<Center><Spinner /></Center>}>
        <Board game={snap.game as never} snap={snap} me={me} isPlayer={isPlayer} act={act} send={send} pending={pending} />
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
        <div className="relative isolate overflow-hidden rounded-2xl border-2 border-[#17204a] bg-hi p-5 text-hi-ink">
          <GameArt meta={mod.meta} className="ticket-art !absolute inset-y-0 right-0 -z-10 hidden w-56 sm:block" />
          <p className="font-bold">Share this code with your friends</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <button onClick={() => void copy(snap.code, 'Room code')} className="font-display text-6xl font-extrabold leading-tight tracking-[0.1em]" aria-label={`Room code ${snap.code.split('').join(' ')}, click to copy`}>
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
          {isHost && players.length < mod.meta.maxPlayers && snap.stake === 0 && (
            <button onClick={() => void run('room:add-bot')} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-rule px-3 py-2.5 text-sm font-semibold text-ink-2 transition hover:border-ink hover:text-ink">
              Add a bot
            </button>
          )}
          {snap.players.some((p) => p.spectator) && <p className="mt-2 text-sm text-ink-3">Watching: {snap.players.filter((p) => p.spectator).map((p) => p.displayName).join(', ')}</p>}
        </div>

        <StakePanel snap={snap} me={me} isHost={isHost} run={run} />

        <div className="flex flex-wrap items-center gap-3">
          {isHost ? (
            <>
              <Button
                size="lg"
                variant="highlight"
                loading={starting || snap.starting}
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
            <motion.li key={p.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={clsx('flex items-center gap-3 rounded-xl px-3 py-2', lookOf(p.cosmetics, 'plate') ? `plate plate-${lookOf(p.cosmetics, 'plate')} border-2` : 'bg-paper-2')}>
              <Avatar avatar={p.avatar} size={36} online={p.connected} frame={p.cosmetics?.frame} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  <PlayerName name={p.displayName} colour={p.cosmetics?.nameColour} />
                  {p.id === me && <span className="font-normal text-ink-3"> (you)</span>}
                </p>
                <p className="text-xs text-ink-3">{p.isBot ? <BotBadge /> : p.id === snap.hostId ? 'Host' : p.isGuest ? 'Guest' : `@${p.username}`}</p>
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
                    {!p.isBot && <MenuItem onClick={() => void emit('room:transfer-host', { playerId: p.id })}>Make host</MenuItem>}
                    <MenuItem onClick={() => void emit('room:kick', { playerId: p.id }).then((r) => !r.ok && toast({ title: r.error, tone: 'bad' }))}>Remove from room</MenuItem>
                    {!p.isBot && <MenuItem onClick={() => setReportFor(p)}>Report</MenuItem>}
                  </div>
                </details>
              )}
              {!isHost && p.id !== me && !p.isBot && (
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
  const games = useMemo(() => listGameMeta().slice().sort((a, b) => a.name.localeCompare(b.name)), []);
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
  // The game's own celebration, for whoever's in the room. A bot's win stays quiet.
  const champ = o.winners[0] ? snap.players.find((p) => p.id === o.winners[0]) : undefined;
  const show = !!champ && !champ.isBot && !o.draw;
  useEffect(() => {
    play(o.draw ? 'tap' : won ? 'win' : 'lose');
    if (!champ && participant) say(o.solo ? 'ui/badge' : 'ui/draw', { after: 500 });
    else if (!won && participant) say('ui/lose', { after: 900 });
    // Badges and level-ups wait for the show to finish.
    if (show) useMoments.getState().setHold(true);
    return () => useMoments.getState().setHold(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [encore, setEncore] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  /** The board stays in view for the celebration, then the page moves down to what you won. */
  const reveal = () => panel.current?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  useEffect(() => {
    if (show) return;
    const t = setTimeout(reveal, 1300);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const reward = useRoom((s) => s.reward);
  const ranked = Object.entries(o.scores).sort((a, b) => b[1] - a[1]);
  const name = (id: string) => snap.players.find((p) => p.id === id)?.displayName ?? 'Player';
  const eligible = snap.players.filter((p) => !p.spectator && p.connected && !p.isBot);
  const bots = snap.players.some((p) => p.isBot && !p.spectator);
  // Then the winner's finisher from the shop, if they have one on.
  const finisher = shopItem(champ?.cosmetics?.celebration)?.look as CelebrationStyle | undefined;
  const solo = o.solo;
  const near = useAlmostThere({}, snap.gameId);
  return (
    <motion.div ref={panel} initial={{ y: 24, opacity: 0, scale: 0.97 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} className="panel relative mt-6 scroll-mt-20 p-6 sm:p-8 lg:scroll-mt-6" role="status">
      {show && <GameCheer gameId={snap.gameId} seed={snap.code + o.summary} voice={won || !participant} onDone={() => { useMoments.getState().setHold(false); setEncore(true); reveal(); }} />}
      {show && finisher && encore && <Celebration style={finisher} play={1} label={champ!.displayName} />}
      <motion.p initial={{ scale: 0.6, rotate: -4 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 12, delay: 0.1 }} className={clsx('origin-left', won ? 'poster text-6xl sm:text-8xl' : 'headline font-display text-5xl font-extrabold sm:text-6xl')}>
        {solo ? 'Run complete!' : o.draw ? 'It’s a draw!' : won ? 'You won!' : participant ? 'Good game!' : 'Game over'}
      </motion.p>
      <p className="mt-3 text-lg text-ink-2">{o.summary}</p>
      {won && (reward?.streak ?? 0) > 1 && <motion.p initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...spring.heavy, delay: 0.4 }} className="mt-3 inline-flex items-center gap-2 rounded-full border-2 border-[#17204a] bg-[#f07b34] py-1 pl-2 pr-4 font-display text-xl font-extrabold text-[#17204a]"><Sticker e="🔥" size={30} /> {reward!.streak} wins in a row</motion.p>}
      {participant && <RewardPanel />}
      <ol className="mt-4 space-y-1">
        {ranked.map(([id, score], i) => (
          <li key={id} className="flex items-center gap-3">
            <span className="w-6 font-hand text-2xl font-bold text-ink-3">{i + 1}</span>
            <span className={clsx('flex flex-1 items-center gap-2 font-semibold', o.winners.includes(id) && 'text-good')}>{name(id)} {snap.players.find((p) => p.id === id)?.isBot && <BotBadge />}</span>
            <span className="font-hand text-2xl font-bold">{score}</span>
          </li>
        ))}
      </ol>
      {user?.isGuest && participant && (
        <p className="mt-4 rounded-xl bg-paper-3 px-4 py-2 text-sm">
          Guest games don’t count towards stats or earn coins. <Link to="/register" className="font-semibold underline">Create an account</Link> to keep your XP, streaks and coins.
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        {participant && (
          <Button size="lg" variant={voted ? 'secondary' : 'highlight'} onClick={() => void emit('room:rematch', { vote: !voted })}>
            {voted ? 'Cancel rematch' : 'Rematch'}
          </Button>
        )}
        {won && !solo && <ShareWin snap={snap} me={me} streak={reward?.streak} />}
        {isHost && <Button size="lg" variant="secondary" onClick={() => void emit('room:lobby')}>Change game or settings</Button>}
        {participant && snap.matchId && hasReplay(snap.gameId) && <Link to={`/replay/${snap.matchId}`} className="font-semibold underline decoration-2 underline-offset-4">Watch the replay</Link>}
        <span className="text-sm text-ink-2">
          {eligible.length > 1 ? `${snap.rematchVotes.length}/${eligible.length} want a rematch` : bots ? 'Bots are always up for another.' : ''}
        </span>
      </div>
      {participant && reward && near.length > 0 && <div className="mt-8"><AlmostThere items={near} /></div>}
      <button onClick={() => useUi.getState().setBugOpen(true)} className="mt-5 text-left text-sm text-ink-3 hover:text-ink">Something not right? <span className="font-semibold underline">Report a bug</span>, it would greatly help in improving the site :)</button>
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
    <div className="flex h-[28rem] flex-col overflow-hidden rounded-3xl border-2 border-[var(--edge)] bg-paper-2">
      <p className="border-b-2 border-rule px-4 py-2.5 font-display font-bold">Chat</p>
      <div ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-4 py-3" aria-live="polite">
        {chat.length === 0 && <p className="text-sm text-ink-3">Say hi to the room.</p>}
        {chat.map((m) =>
          m.from === 'system' ? (
            <p key={m.id} className="text-center text-xs text-ink-3">{m.text}</p>
          ) : (
            <div key={m.id} className={clsx('max-w-[85%]', m.from === me && 'ml-auto text-right')}>
              <p className="text-xs text-ink-3">{m.from === me ? 'You' : <PlayerName name={m.name} colour={snap.players.find((p) => p.id === m.from)?.cosmetics?.nameColour} />}</p>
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

// ── Coins, reactions, countdown ────────────────────────────────────────────

function StakePanel({ snap, me, isHost, run }: { snap: RoomSnapshot; me: string; isHost: boolean; run(ev: 'room:stake', p: { amount: number }): Promise<boolean> }) {
  const { data: wallet } = useWallet();
  const meP = snap.players.find((p) => p.id === me);
  const players = snap.players.filter((p) => !p.spectator);
  const guests = players.filter((p) => p.isGuest);
  if (!snap.isPrivate) return null;
  const canSet = isHost && !meP?.isGuest;
  if (!canSet && snap.stake === 0) return null;
  const short = wallet && snap.stake > wallet.balance;
  return (
    <div className="rounded-2xl border-2 border-[#e8c15a] bg-[#fffaf0] p-4 text-[#3b2c05] dark:bg-[#3a3418] dark:text-[#fff4c2]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-display text-lg font-bold">
          <CoinIcon size={22} /> {snap.stake ? `Playing for ${snap.stake} coins each` : 'Play for coins?'}
        </p>
        {canSet && (
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Stake per player">
            {STAKE_OPTIONS.map((a) => (
              <button
                key={a}
                role="radio"
                aria-checked={snap.stake === a}
                onClick={() => void run('room:stake', { amount: a })}
                className={clsx('rounded-full border-2 px-3 py-1 text-sm font-bold transition', snap.stake === a ? 'border-[#8a6508] bg-[#f5c842] text-[#3b2c05]' : 'border-[#e8c15a] hover:bg-[#f5c842]/30')}
              >
                {a === 0 ? 'Just for fun' : a}
              </button>
            ))}
          </div>
        )}
      </div>
      {snap.stake > 0 && (
        <ul className="mt-2 space-y-0.5 text-sm">
          <li>Everyone puts in {snap.stake}. Winner takes the pot of {snap.stake * players.length}; a draw gives everyone their coins back.</li>
          <li>Getting ready means you agree to the stake. Leaving mid-game counts as a loss.</li>
          {guests.length > 0 && <li className="font-semibold text-bad">{guests.map((g) => g.displayName).join(', ')} need{guests.length === 1 ? 's' : ''} a free account to play for coins.</li>}
          {short && <li className="font-semibold text-bad">You only have {wallet!.balance} coins.</li>}
        </ul>
      )}
    </div>
  );
}

function RewardPanel() {
  const reward = useRoom((s) => s.reward);
  const { data: user } = useMe();
  useEffect(() => {
    if (reward && reward.coins > 0) setTimeout(() => play('coin'), 500);
  }, [reward]);
  if (!user || user.isGuest) return null;
  if (!reward) return <p className="mt-4 flex items-center gap-2 text-sm text-ink-3"><Spinner className="size-4" /> Adding up your coins…</p>;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 flex flex-wrap items-start gap-5 rounded-2xl bg-[#fffaf0] p-4 text-[#3b2c05] ring-2 ring-[#e8c15a] dark:bg-[#3a3418] dark:text-[#fff4c2]">
      <div className="flex items-center gap-3">
        <motion.span initial={{ rotateY: 0 }} animate={{ rotateY: 720 }} transition={{ duration: 1.1, ease: 'easeOut' }}>
          <CoinIcon size={44} />
        </motion.span>
        <div>
          <p className="font-display text-3xl font-extrabold leading-none">
            {reward.coins >= 0 ? '+' : ''}
            <CountUp value={reward.coins} duration={1200} />
          </p>
          <p className="text-sm opacity-80">coins, +{reward.xp} XP</p>
        </div>
      </div>
      <ul className="min-w-40 max-w-sm flex-1 space-y-0.5 text-sm">
        {reward.coins === 0 && reward.breakdown.length === 0 && !reward.capped && <li>Very short games don’t pay coins.</li>}
        {reward.breakdown.map((b, i) => (
          <motion.li key={b.label} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.12 }} className="flex justify-between gap-3">
            <span>{b.label}</span>
            <b className={b.coins < 0 ? 'text-bad' : undefined}>{b.coins > 0 ? '+' : ''}{b.coins}</b>
          </motion.li>
        ))}
        {reward.mastery && (
          <motion.li initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring.heavy, delay: 0.5 }} className="mt-1 rounded-lg bg-[#f5c842] px-2 py-1 font-bold text-[#3b2c05]">
            {getGame(reward.mastery.game)?.meta.name}: you’re now a {reward.mastery.tier}!{reward.mastery.item && ` “${reward.mastery.item}” unlocked.`}
          </motion.li>
        )}
        {reward.capped && <li className="text-xs opacity-80">You’ve hit today’s limit for match coins — bonuses and stakes still count.</li>}
      </ul>
      {reward.packet && (
        <div className="flex items-center gap-3 self-center">
          <motion.span initial={{ rotate: -14 }} animate={{ rotate: [0, -8, 8, 0] }} transition={{ delay: 0.9, duration: 0.5 }}><PacketArt className="h-20" /></motion.span>
          <div className="w-28">
            <div className="flex gap-1" role="img" aria-label={`${reward.packet.crunches} of ${PACKET.size} crunches`}>{Array.from({ length: PACKET.size }, (_, i) => { const on = reward.packet!.packets > 0 && reward.packet!.crunches === 0 ? true : i < reward.packet!.crunches; return <motion.span key={i} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ ...spring.snap, delay: 0.7 + i * 0.12 }} className={clsx('h-3.5 flex-1 rounded-full border-2 border-[#17204a]', on ? 'bg-[#ffd23f]' : 'bg-white/60')} />; })}</div>
            {reward.packet.packets > 0 ? <button onClick={() => useMoments.getState().setPacket(true)} className="press press-sm mt-2 h-9 rounded-xl bg-[#e2473f] px-3 text-sm font-bold text-white">Open packet</button> : <p className="mt-1.5 text-sm font-semibold">+{reward.packet.gained} crunch{reward.packet.gained > 1 ? 'es' : ''}</p>}
          </div>
        </div>
      )}
      {reward.newCard && getGame(reward.newCard) && (
        <Link to="/album" className="flex items-center gap-3 self-center" aria-label={`New card for your album: ${getGame(reward.newCard)!.meta.name}`}>
          <motion.span className="block w-20" initial={{ rotateY: 180, scale: 0.6 }} animate={{ rotateY: 0, scale: 1 }} transition={{ ...spring.heavy, delay: 0.7 }} style={{ transformPerspective: 700 }}><GameCover meta={getGame(reward.newCard)!.meta} still /></motion.span>
          <span className="text-sm font-bold">New card for<br />your album</span>
        </Link>
      )}
      <SavingFor bare className="min-w-52 self-center" />
      <Link to="/shop" className="self-center rounded-xl bg-[#f5c842] px-3 py-2 text-sm font-bold text-[#3b2c05] hover:brightness-95">
        <CountUp value={reward.balance} /> coins in your wallet
      </Link>
    </motion.div>
  );
}

function ReactionBar({ snap, me }: { snap: RoomSnapshot; me: string }) {
  const toast = useUi((s) => s.toast);
  if (!snap.players.some((p) => p.id === me)) return null;
  return (
    <div className="scrollbar-none flex gap-1 overflow-x-auto max-sm:order-last sm:-mt-2" role="group" aria-label="Send a reaction">
      {REACTIONS.map((e) => (
        <button
          key={e}
          onClick={() => void emit('room:react', { emoji: e }).then((r) => !r.ok && r.error !== 'Easy there!' && toast({ title: r.error, tone: 'bad' }))}
          className="grid size-10 shrink-0 place-items-center rounded-full transition hover:-rotate-6 hover:scale-125 active:scale-90"
          aria-label={`React ${e}`}
        >
          <Sticker e={e} size={32} />
        </button>
      ))}
    </div>
  );
}

function FloatingReactions({ snap }: { snap: RoomSnapshot }) {
  const reactions = useRoom((s) => s.reactions);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0 overflow-visible" aria-hidden>
      {reactions.map((r) => (
        <span key={r.id} className="float-up absolute bottom-6 flex flex-col items-center" style={{ left: `${r.x}%` }}>
          <Sticker e={r.emoji} size={52} />
          <span className="rounded-full bg-ink/70 px-1.5 text-[10px] font-semibold text-paper">{snap.players.find((p) => p.id === r.from)?.displayName ?? ''}</span>
        </span>
      ))}
    </div>
  );
}
