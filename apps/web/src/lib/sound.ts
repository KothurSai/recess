/**
 * Sound effects, made on the spot (nothing to download). Four packs: each is a small set of
 * instruments, and every cue is a phrase played on them, with a little variation each time so
 * repeated moves never sound like a machine.
 */
let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let enabled = true;
type Pack = 'classic' | 'wood' | 'tabla' | 'arcade' | 'musicbox';
let pack: Pack = 'classic';

export const setSoundEnabled = (v: boolean) => void (enabled = v);
export const soundOn = () => enabled;
/** The sound pack from the shop (null for the usual sounds). */
export const setSoundPack = (p: string | null | undefined) => void (pack = (['wood', 'tabla', 'arcade', 'musicbox'] as string[]).includes(p ?? '') ? (p as Pack) : 'classic');

export function ac() {
  if (!ctx) {
    const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!A) return null;
    ctx = new A();
    // Everything goes through a gentle limiter and a touch of room.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14;
    limit.connect(ctx.destination);
    const room = ctx.createConvolver();
    const n = Math.floor(ctx.sampleRate * 0.55);
    const ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) for (let i = 0, d = ir.getChannelData(ch); i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.2;
    room.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.14;
    const bus = ctx.createGain();
    bus.connect(limit);
    bus.connect(room).connect(wet).connect(limit);
    out = bus;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

const vary = (x: number, by = 0.03) => x * (1 + (Math.random() - 0.5) * 2 * by);

/** Partials that ring and fade: bells, wood bars, plucked strings. */
function ring(freq: number, at: number, dur: number, gain: number, partials: [number, number, number][], type: OscillatorType = 'sine') {
  const a = ac()!;
  const t = a.currentTime + at;
  for (const [mult, level, decay] of partials) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.value = freq * mult;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain * level, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * decay);
    o.connect(g).connect(out!);
    o.start(t);
    o.stop(t + dur * decay + 0.03);
  }
}
/** A burst of filtered noise: taps, chalk, claps, cymbals. */
function hiss(at: number, dur: number, gain: number, freq: number, q = 1, kind: BiquadFilterType = 'bandpass') {
  const a = ac()!;
  const t = a.currentTime + at;
  const n = Math.ceil(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  for (let i = 0, d = buf.getChannelData(0); i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = kind;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  s.connect(f).connect(g).connect(out!);
  s.start(t);
}
/** A drum: pitch drops as it's struck. */
function thump(from: number, to: number, at: number, dur: number, gain: number) {
  const a = ac()!;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const MARIMBA: [number, number, number][] = [[1, 1, 1], [3.93, 0.28, 0.35], [9.2, 0.07, 0.15]];
const BELL: [number, number, number][] = [[1, 1, 1], [2.01, 0.5, 0.8], [2.99, 0.32, 0.55], [4.2, 0.2, 0.35], [5.4, 0.1, 0.25]];
const TINY: [number, number, number][] = [[1, 1, 1], [5.8, 0.18, 0.4]];

/** One note and one knock per pack; everything else is built from them. */
const PACKS: Record<Pack, { note(f: number, at: number, len?: number, g?: number): void; knock(at: number, g?: number): void }> = {
  classic: { note: (f, at, len = 0.45, g = 0.16) => ring(vary(f, 0.004), at, len, g, MARIMBA), knock: (at, g = 0.3) => (hiss(at, 0.045, g, vary(2100, 0.15), 1.4), thump(vary(420), 190, at, 0.07, g * 0.4)) },
  wood: { note: (f, at, len = 0.3, g = 0.2) => (ring(vary(f / 2, 0.006), at, len, g, [[1, 1, 1], [2.7, 0.4, 0.4]]), hiss(at, 0.03, 0.12, 1500, 2)), knock: (at, g = 0.5) => (hiss(at, 0.03, g, vary(1250, 0.2), 3), thump(vary(310), 120, at, 0.11, g * 0.7)) },
  tabla: { note: (f, at, len = 0.5, g = 0.24) => (ring(vary(f / 2, 0.005), at, len, g, [[1, 1, 1], [2.02, 0.5, 0.6], [3.01, 0.3, 0.4]]), hiss(at, 0.02, 0.1, 3200, 1)), knock: (at, g = 0.5) => (Math.random() < 0.5 ? thump(vary(210), 78, at, 0.34, g * 0.9) : (ring(vary(392), at, 0.32, g * 0.45, [[1, 1, 1], [2.02, 0.5, 0.6]]), hiss(at, 0.02, g * 0.3, 3600))) },
  arcade: { note: (f, at, len = 0.16, g = 0.05) => ring(f, at, len, g, [[1, 1, 1]], 'square'), knock: (at, g = 0.06) => (ring(vary(620, 0.1), at, 0.06, g, [[1, 1, 1]], 'square'), ring(vary(930, 0.1), at + 0.04, 0.06, g, [[1, 1, 1]], 'square')) },
  musicbox: { note: (f, at, len = 1, g = 0.12) => ring(vary(f * 2, 0.002), at, len, g, TINY), knock: (at, g = 0.12) => ring([1568, 1760, 2093, 2349][Math.floor(Math.random() * 4)]!, at, 0.7, g, TINY) },
};

const run = (notes: number[], step: number, len?: number, g?: number) => notes.forEach((f, i) => PACKS[pack].note(f, i * step, len, g));
const N = { C4: 261.6, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, F5: 698.5, G5: 784, A5: 880, B5: 987.8, C6: 1046.5, E6: 1318.5, G6: 1568 };

const cues = {
  tap: () => PACKS[pack].knock(0),
  move: () => (PACKS[pack].knock(0), PACKS[pack].note([N.C5, N.D5, N.E5, N.G5][Math.floor(Math.random() * 4)]!, 0.03, 0.2, pack === 'arcade' ? 0.035 : 0.09)),
  turn: () => run([N.G5, N.C6], 0.11),
  error: () => (thump(190, 90, 0, 0.16, 0.3), thump(160, 80, 0.13, 0.2, 0.3)),
  win: () => {
    run([N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6], 0.1, 0.6);
    [N.C4, N.E4, N.G4].forEach((f) => PACKS[pack].note(f, 0.62, 1.1));
    for (let i = 0; i < 14; i++) hiss(0.65 + Math.random() * 0.9, 0.06, 0.06, 1100 + Math.random() * 1600, 1.2);
    hiss(0.6, 0.9, 0.07, 7000, 0.5, 'highpass');
  },
  lose: () => run([N.G4, N.E4, N.C4], 0.16, 0.5),
  bell: () => [0, 0.17, 0.34, 0.51].forEach((t) => ring(vary(1180, 0.01), t, 0.9, 0.09, BELL)),
  join: () => run([N.E5, N.A5], 0.09, 0.3),
  coin: () => [0, 0.09, 0.17].forEach((t, i) => ring([1975, 2637, 3136][i]!, t, 0.35, 0.06, TINY)),
  /** Foil tearing. */
  rip: () => { for (let i = 0; i < 9; i++) hiss(i * 0.026, 0.05, 0.16 + Math.random() * 0.1, 2600 + Math.random() * 3800, 0.8); },
  shake: () => { for (let i = 0; i < 4; i++) hiss(i * 0.09, 0.07, 0.12, 3800, 0.7); },
  /** What you found, better by rarity. */
  common: () => run([N.C5, N.G5], 0.1),
  rare: () => run([N.C5, N.E5, N.G5, N.B5], 0.09, 0.7),
  epic: () => (run([N.C5, N.E5, N.G5, N.C6, N.E6], 0.085, 0.9), hiss(0.4, 0.8, 0.06, 7600, 0.5, 'highpass')),
  legendary: () => {
    thump(120, 45, 0, 0.7, 0.5);
    run([N.C5, N.F5, N.A5, N.C6, N.E5, N.G5, N.C6, N.E6, N.G6], 0.09, 1.2);
    hiss(0.7, 1.4, 0.09, 6500, 0.4, 'highpass');
  },
  badge: () => (run([N.G4, N.C5, N.E5, N.G5], 0.08, 0.6), [N.C5, N.E5, N.G5].forEach((f) => PACKS[pack].note(f, 0.4, 1))),
  crunch: () => { for (let i = 0; i < 5; i++) hiss(i * 0.03 + Math.random() * 0.02, 0.035, 0.22, 1400 + Math.random() * 2600, 1.1); },
  boom: () => (thump(150, 38, 0, 0.6, 0.7), hiss(0, 0.4, 0.2, 500, 0.5, 'lowpass')),
  pop: () => thump(vary(300, 0.3), 900, 0, 0.08, 0.16),
  whoosh: () => hiss(0, 0.45, 0.14, 900, 0.6),
};

export type Cue = keyof typeof cues;

export function play(cue: Cue) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    if (ac()) cues[cue]();
  } catch {
    /* audio unavailable – ignore */
  }
}
/** Hear a pack without switching to it. */
export function tryPack(p: string) {
  const was = pack;
  setSoundPack(p);
  play('move');
  setTimeout(() => { setSoundPack(p); play('move'); setSoundPack(was); }, 220);
  setTimeout(() => { setSoundPack(p); play('turn'); setSoundPack(was); }, 440);
  setSoundPack(was);
}

// ── The announcer ────────────────────────────────────────────────────────────

let voiceOn = true;
let speaking: HTMLAudioElement | null = null;
export const setVoiceEnabled = (v: boolean) => {
  voiceOn = v;
  if (!v) speaking?.pause();
};
/** Play a recorded line from public/voice (e.g. "win/ludo-2", "housie/47"). One voice at a time. */
export function say(line: string, { force, after = 0 }: { force?: boolean; after?: number } = {}) {
  if (typeof window === 'undefined' || (!force && (!enabled || !voiceOn))) return;
  setTimeout(() => {
    speaking?.pause();
    speaking = new Audio(`/voice/${line}.mp3`);
    speaking.volume = 0.9;
    void speaking.play().catch(() => undefined);
  }, after);
}
