import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { DRAW_COLOURS, type DrawingState, type Stroke } from '@recess/shared';
import { Button, Input } from '@/components/ui';
import { PlayerStrip, TurnBanner, type BoardProps } from './common';
import { nameOf } from './kit';

type View = Omit<DrawingState, 'word'> & { word: string | null; masked: string };

const SIZE = 1000;
const WIDTHS = [4, 10, 22];
const MAX_INK = 3000;
const BATCH_MS = 110;

function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[], scale: number) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.strokeStyle = DRAW_COLOURS[s.colour] ?? '#000';
    ctx.lineWidth = s.width * scale;
    ctx.beginPath();
    s.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * scale, y * scale) : ctx.lineTo(x * scale, y * scale)));
    if (s.points.length === 1) ctx.lineTo(s.points[0]![0] * scale + 0.1, s.points[0]![1] * scale);
    ctx.stroke();
  }
}

export default function DrawingBoard({ game: g, snap, me, isPlayer, act, send, pending }: BoardProps<View>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [colour, setColour] = useState(0);
  const [width, setWidth] = useState(WIDTHS[1]!);
  const [guess, setGuess] = useState('');
  const isDrawer = g.drawer === me;
  const drawing = isDrawer && g.phase === 'draw';
  // The drawer's in-progress stroke, shown instantly before the server echoes it back.
  const live = useRef<Stroke | null>(null);
  const queue = useRef<[number, number][]>([]);
  const sentInk = useRef(0);
  const guessLog = useRef<HTMLOListElement>(null);

  const redraw = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    const strokes = g.strokes.slice();
    const l = live.current;
    if (l) {
      const idx = strokes.findIndex((s) => s.id === l.id);
      if (idx === -1) strokes.push(l);
      else if (strokes[idx]!.points.length < l.points.length) strokes[idx] = l;
    }
    paint(ctx, strokes, c.width / SIZE);
  }, [g.strokes]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ro = new ResizeObserver(() => {
      const px = Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (c.width !== px) {
        c.width = px;
        c.height = px;
      }
      redraw();
    });
    ro.observe(c);
    return () => ro.disconnect();
  }, [redraw]);
  useEffect(redraw, [redraw]);
  useEffect(() => {
    guessLog.current?.scrollTo({ top: guessLog.current.scrollHeight });
  }, [g.guesses.length]);
  useEffect(() => {
    live.current = null;
    sentInk.current = 0;
  }, [g.drawer, g.phase]);

  // Flush queued points every ~110 ms while drawing.
  useEffect(() => {
    if (!drawing) return;
    const t = setInterval(() => {
      const l = live.current;
      if (!l || queue.current.length === 0) return;
      while (queue.current.length) {
        const batch = queue.current.splice(0, 48);
        send({ type: 'stroke', id: l.id, colour: l.colour, width: l.width, points: batch });
      }
    }, BATCH_MS);
    return () => clearInterval(t);
  }, [drawing, send]);

  const toBoard = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [Math.round(Math.min(SIZE, Math.max(0, ((e.clientX - r.left) / r.width) * SIZE))), Math.round(Math.min(SIZE, Math.max(0, ((e.clientY - r.top) / r.height) * SIZE)))];
  };
  const inkLeft = MAX_INK - Math.max(g.ink, sentInk.current);
  const onDown = (e: React.PointerEvent) => {
    if (!drawing || inkLeft <= 0) return;
    canvas.current!.setPointerCapture(e.pointerId);
    const p = toBoard(e);
    live.current = { id: `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, colour, width, points: [p] };
    queue.current = [p];
    sentInk.current = g.ink + 1;
    redraw();
  };
  const onMove = (e: React.PointerEvent) => {
    const l = live.current;
    if (!drawing || !l || !e.buttons) return;
    const p = toBoard(e);
    const prev = l.points.at(-1)!;
    if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) < 6) return; // thin out the points
    if (sentInk.current >= MAX_INK) return;
    l.points.push(p);
    queue.current.push(p);
    sentInk.current += 1;
    redraw();
  };
  const onUp = () => {
    const l = live.current;
    if (l && queue.current.length) {
      while (queue.current.length) send({ type: 'stroke', id: l.id, colour: l.colour, width: l.width, points: queue.current.splice(0, 48) });
    }
  };

  const solved = g.solvedBy.includes(me);
  const banner = { ...snap, deadline: g.deadline };

  return (
    <div className="space-y-4">
      <PlayerStrip snap={snap} me={me} ids={g.players} scores={g.scores} extra={(id) => (id === g.drawer ? <span aria-label="drawing">✏️</span> : g.solvedBy.includes(id) ? <span aria-label="guessed it">✓</span> : null)} />
      <TurnBanner
        snap={banner}
        me={me}
        yourTurn={g.phase === 'pick' ? 'Pick something to draw' : 'Draw it — no letters or numbers!'}
        waitingFor={g.phase === 'pick' ? `${nameOf(g.names, g.drawer)} is choosing…` : g.phase === 'reveal' ? 'Time’s up!' : solved ? 'You got it! Watch the others squirm' : `Guess what ${nameOf(g.names, g.drawer)} is drawing`}
        total={g.phase === 'draw' ? g.cfg.drawSeconds : undefined}
      >
        <span className="text-sm font-semibold text-ink-2">Turn {g.turnIndex + 1} of {g.queue.length}</span>
      </TurnBanner>

      {g.phase === 'pick' && isDrawer && (
        <div className="flex flex-wrap justify-center gap-3">
          {g.options.map((w, i) => (
            <Button key={w} size="lg" variant="secondary" loading={pending} onClick={() => void act({ type: 'pick', word: i })}>
              {w}
            </Button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-center gap-x-1 font-display text-3xl font-bold" aria-label={g.word && (isDrawer || solved || g.phase === 'reveal' || g.phase === 'done') ? `Word: ${g.word}` : `Word: ${g.masked.replace(/ /g, '').length} letters`}>
        {g.word && (isDrawer || solved || g.phase === 'reveal' || g.phase === 'done') ? (
          <span className="hl">{g.word}</span>
        ) : (
          <>
            {[...g.masked].map((c, i) => (c === ' ' ? <span key={i} className="w-4" /> : <span key={i} className="inline-block w-6 border-b-4 border-ink text-center leading-none">{c === '_' ? '\u00a0' : c}</span>))}
            {g.phase === 'draw' && <span className="ml-3 self-center text-sm font-normal text-ink-3">{g.masked.replace(/ /g, '').length} letters</span>}
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-3">
          <canvas
            ref={canvas}
            className={clsx('mx-auto block aspect-square w-full max-w-[min(94vw,36rem)] touch-none rounded-2xl border-2 border-ink/70 bg-white shadow-ink', drawing && 'cursor-crosshair')}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            role="img"
            aria-label={drawing ? 'Drawing canvas' : `${nameOf(g.names, g.drawer)}’s drawing`}
          />
          {drawing && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="flex gap-1" role="radiogroup" aria-label="Colour">
                {DRAW_COLOURS.map((c, i) => (
                  <button key={c} role="radio" aria-checked={colour === i} aria-label={i === DRAW_COLOURS.length - 1 ? 'Eraser (white)' : `Colour ${i + 1}`} onClick={() => setColour(i)} className={clsx('size-8 rounded-full border-2', colour === i ? 'border-ink ring-2 ring-hi' : 'border-rule')} style={{ background: c }} />
                ))}
              </div>
              <div className="flex gap-1" role="radiogroup" aria-label="Pen size">
                {WIDTHS.map((w) => (
                  <button key={w} role="radio" aria-checked={width === w} aria-label={`Pen size ${w}`} onClick={() => setWidth(w)} className={clsx('grid size-9 place-items-center rounded-lg border-2', width === w ? 'border-ink bg-paper-3' : 'border-rule')}>
                    <span className="rounded-full bg-ink" style={{ width: w / 2 + 3, height: w / 2 + 3 }} />
                  </button>
                ))}
              </div>
              <Button size="sm" variant="secondary" onClick={() => void act({ type: 'undo' })}>Undo</Button>
              <Button size="sm" variant="danger" onClick={() => void act({ type: 'clear' })}>Clear</Button>
              <span className="text-xs text-ink-3">Ink {Math.max(0, Math.round((inkLeft / MAX_INK) * 100))}%</span>
            </div>
          )}
        </div>
        <aside className="flex flex-col gap-2">
          <ol ref={guessLog} className="h-64 space-y-1 overflow-y-auto rounded-2xl border-2 border-rule bg-paper-2 p-3 text-sm lg:h-[28rem]" aria-label="Guesses" aria-live="polite">
            {g.guesses.map((x, i) => (
              <li key={i} className={clsx(x.correct && 'font-semibold text-good', x.close && 'text-c-orange')}>
                <b>{nameOf(g.names, x.player)}</b>: {x.correct ? (x.text ? `${x.text} ✓` : 'guessed it!') : x.text}
                {x.close && x.player === me && ' — so close!'}
              </li>
            ))}
          </ol>
          {isPlayer && !isDrawer && g.phase === 'draw' && !solved && (
            <form
              className="flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const t = guess.trim();
                if (!t) return;
                setGuess('');
                await act({ type: 'guess', text: t });
              }}
            >
              <Input value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={40} placeholder="Type your guess" aria-label="Your guess" autoComplete="off" autoFocus />
              <Button type="submit" disabled={!guess.trim()}>Guess</Button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
