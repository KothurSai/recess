import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { findLine, listGameMeta } from '@recess/shared';
import { Button, Logo } from '@/components/ui';
import { GameCover } from '@/components/GameCover';
import { JoinRoomModal } from '@/components/PlayActions';
import { ThemeToggle } from '@/components/ThemeToggle';
import { TicTacToeGrid } from '@/games/TicTacToeBoard';
import { api } from '@/lib/api';
import { useGames } from '@/lib/queries';
import { play } from '@/lib/sound';

export default function Landing() {
  const [joinOpen, setJoinOpen] = useState(false);
  const navigate = useNavigate();
  const all = listGameMeta();
  // One shelf of favourites from every corner of the playground; the rest are a click away.
  const FEATURED = ['hand-cricket', 'ludo', 'carrom', 'name-place-animal-thing', 'kabaddi', 'antakshari', 'guess-the-drawing', 'snake-and-ladder'];
  const games = FEATURED.map((id) => all.find((g) => g.id === id)).filter((g) => g !== undefined);
  const others = all.filter((g) => !FEATURED.includes(g.id));
  return (
    <div className="ruled min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Logo />
        <nav className="flex items-center gap-1 sm:gap-3" aria-label="Main">
          <Link to="/games" className="hidden rounded-lg px-3 py-2 font-semibold hover:bg-ink/5 sm:block">Games</Link>
          <Link to="/leaderboards" className="hidden rounded-lg px-3 py-2 font-semibold hover:bg-ink/5 sm:block">Leaderboards</Link>
          <ThemeToggle />
          <Link to="/login" className="rounded-lg px-3 py-2 font-semibold hover:bg-ink/5">Sign in</Link>
        </nav>
      </header>

      <main>
        {/* Hero: the headline on the left, a real playable notebook doodle on the right. */}
        <section className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 lg:grid-cols-[1.1fr_1fr] lg:pt-14">
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-3 w-0.5 bg-margin/50 sm:left-5 lg:-left-6" />
          <div>
            <h1 className="font-display text-[clamp(3rem,8vw,6.2rem)] font-extrabold leading-[0.92] tracking-tight">
              Your childhood.
              <br />
              One more round.
            </h1>
            <p className="mt-6 max-w-lg text-xl leading-relaxed text-ink-2">
              Hand Cricket, Name Place Animal Thing, Dots and Boxes and the rest of the back-bench classics — played live with your friends, from any phone or laptop.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" variant="highlight" onClick={() => navigate('/login')}>Play now — no sign-up</Button>
              <Button size="lg" variant="secondary" onClick={() => setJoinOpen(true)}>I have a room code</Button>
            </div>
            <p className="mt-6 font-hand text-2xl text-ink-2">Free. No downloads. Rooms hold up to 12 friends.</p>
          </div>
          <DemoBoard />
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12" aria-labelledby="games-h">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <h2 id="games-h" className="font-display text-4xl font-extrabold">The timetable</h2>
            <Link to="/games" className="font-semibold underline decoration-2 underline-offset-4">See every game</Link>
          </div>
          <div className="scrollbar-none -mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-4 lg:grid lg:grid-cols-4 lg:overflow-visible">
            {games.map((g, i) => (
              <Link key={g.id} to={`/games/${g.id}`} className="w-56 shrink-0 snap-start lg:w-auto">
                <GameCover meta={g} tilt={i % 2 === 0 ? -1 : 1} />
              </Link>
            ))}
          </div>
          <p className="mt-4 text-ink-2">
            Also on the timetable: {others.slice(0, 8).map((g) => g.name).join(', ')} and {others.length - 8} more.
          </p>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12" aria-labelledby="how-h">
          <h2 id="how-h" className="mb-8 font-display text-4xl font-extrabold">How a round works</h2>
          <ol className="grid gap-6 md:grid-cols-3">
            {[
              ['Pick a game', 'Choose from the classics and tweak the rules the way your class played them — overs, board size, categories.'],
              ['Share the code', 'Send the six-letter room code or invite link to your group. Friends join from any device, no install.'],
              ['Play live', 'Every move syncs instantly. The server keeps score and keeps everyone honest. Rematch with one tap.'],
            ].map(([t, d], i) => (
              <li key={t} className="relative pl-14">
                <span className="absolute left-0 top-0 grid size-11 place-items-center rounded-full border-2 border-ink font-hand text-3xl font-bold">{i + 1}</span>
                <h3 className="font-display text-2xl font-bold">{t}</h3>
                <p className="mt-1 text-lg text-ink-2">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <LiveNow />

        <section className="mx-auto max-w-6xl px-5 py-16 text-center">
          <p className="mx-auto max-w-2xl font-display text-4xl font-extrabold sm:text-5xl">The bell’s about to ring. Get one more game in.</p>
          <div className="mt-8 flex justify-center gap-3">
            <Button size="lg" variant="highlight" onClick={() => navigate('/login')}>Start playing</Button>
            <Button size="lg" variant="secondary" onClick={() => navigate('/register')}>Create an account</Button>
          </div>
        </section>
      </main>

      <footer className="border-t-2 border-rule">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-ink-2">
          <Logo className="text-lg" />
          <p>Made for everyone who played on the last page of their notebook.</p>
          <Link to="/legal" className="underline">Terms and privacy</Link>
        </div>
      </footer>
      <JoinRoomModal open={joinOpen} onClose={() => setJoinOpen(false)} />
    </div>
  );
}

/** Real-time numbers only — no invented testimonials. */
function LiveNow() {
  const { data: live } = useQuery({ queryKey: ['live'], queryFn: () => api<{ online: number; rooms: number; playing: number }>('/api/stats/live'), refetchInterval: 30_000 });
  const { data } = useGames();
  const popular = (data?.games ?? []).filter((g) => g.plays30d > 0).sort((a, b) => b.plays30d - a.plays30d).slice(0, 3);
  return (
    <section className="mx-auto max-w-6xl px-5 py-12" aria-labelledby="live-h">
      <div className="rounded-3xl bg-ink p-8 text-paper sm:p-10">
        <h2 id="live-h" className="font-display text-3xl font-extrabold">On the playground right now</h2>
        <div className="mt-6 flex flex-wrap gap-x-12 gap-y-4">
          <Stat n={live?.online ?? 0} label="players online" />
          <Stat n={live?.playing ?? 0} label="games in progress" />
          <Stat n={live?.rooms ?? 0} label="open rooms" />
        </div>
        <p className="mt-6 text-lg opacity-80">
          {popular.length
            ? `Most played this month: ${popular.map((g) => `${g.name} (${g.plays30d})`).join(', ')}.`
            : 'Quiet right now — start a room and be the first one on the playground today.'}
        </p>
      </div>
    </section>
  );
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <p>
    <span className="block font-hand text-6xl font-bold leading-none text-hi">{n}</span>
    <span className="opacity-80">{label}</span>
  </p>
);

/** Playable single-player Tic Tac Toe against a simple bot, entirely client-side. */
function DemoBoard() {
  const [board, setBoard] = useState<(0 | 1 | null)[]>(Array(9).fill(null));
  const [score, setScore] = useState({ you: 0, pencil: 0 });
  const line = useMemo(() => {
    for (let i = 0; i < 9; i++) {
      const l = board[i] !== null ? findLine(board, 3, 3, i) : null;
      if (l) return { l, who: board[i] };
    }
    return null;
  }, [board]);
  const full = board.every((c) => c !== null);
  const over = !!line || full;

  const botMove = (b: (0 | 1 | null)[]) => {
    const empty = b.flatMap((v, i) => (v === null ? [i] : []));
    const tryWin = (mark: 0 | 1) => empty.find((i) => findLine(b.map((v, k) => (k === i ? mark : v)), 3, 3, i));
    // Win, else block, else centre, else random — beatable on purpose.
    return tryWin(1) ?? (Math.random() < 0.85 ? tryWin(0) : undefined) ?? (b[4] === null ? 4 : empty[Math.floor(Math.random() * empty.length)]);
  };

  const place = (cell: number) => {
    if (over || board[cell] !== null) return;
    play('move');
    const b = board.slice();
    b[cell] = 0;
    if (findLine(b, 3, 3, cell)) {
      setBoard(b);
      setScore((s) => ({ ...s, you: s.you + 1 }));
      play('win');
      return;
    }
    if (b.every((c) => c !== null)) return setBoard(b);
    setBoard(b);
    setTimeout(() => {
      const m = botMove(b);
      if (m === undefined) return;
      const b2 = b.slice();
      b2[m] = 1;
      setBoard(b2);
      if (findLine(b2, 3, 3, m)) {
        setScore((s) => ({ ...s, pencil: s.pencil + 1 }));
        play('lose');
      }
    }, 380);
  };

  return (
    <motion.div initial={{ rotate: 0, opacity: 0, y: 20 }} animate={{ rotate: -1.5, opacity: 1, y: 0 }} transition={{ type: 'spring', damping: 18, delay: 0.1 }} className="relative mx-auto w-[94%] max-w-md rounded-[28px] border-2 border-ink/15 bg-paper-2 p-6 shadow-ink sm:p-8">
      <span aria-hidden className="absolute -top-3 left-10 h-6 w-24 rotate-2 rounded-sm bg-hi/80" />
      <div className="mb-4 flex items-baseline justify-between">
        <p className="font-display text-xl font-bold">Warm up: you vs the pencil</p>
        <p className="font-hand text-2xl font-bold">
          {score.you}–{score.pencil}
        </p>
      </div>
      <div className="flex justify-center">
        <TicTacToeGrid board={board} size={3} winLine={line?.l ?? null} canPlay={!over} onPlace={place} />
      </div>
      <div className="mt-4 flex min-h-10 items-center justify-between">
        <p className="font-hand text-2xl">{line ? (line.who === 0 ? 'You got it!' : 'The pencil wins this one.') : full ? 'Draw. Classic.' : 'You’re X. Tap a square.'}</p>
        {over && (
          <Button size="sm" variant="secondary" onClick={() => setBoard(Array(9).fill(null))}>
            Again
          </Button>
        )}
      </div>
    </motion.div>
  );
}
