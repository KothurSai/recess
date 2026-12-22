/**
 * Tiny synthesized sound effects (no audio files to download).
 * Each cue is a couple of oscillator blips shaped to feel like pencil taps and a school bell.
 */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

function ac() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function blip(freq: number, at: number, dur: number, type: OscillatorType = 'triangle', gain = 0.08) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + at);
  g.gain.setValueAtTime(0, a.currentTime + at);
  g.gain.linearRampToValueAtTime(gain, a.currentTime + at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + at);
  o.stop(a.currentTime + at + dur + 0.02);
}

const cues = {
  tap: () => blip(660, 0, 0.07, 'triangle', 0.05),
  move: () => blip(520, 0, 0.09, 'square', 0.03),
  turn: () => (blip(784, 0, 0.1), blip(988, 0.08, 0.14)),
  error: () => (blip(220, 0, 0.12, 'sawtooth', 0.04), blip(180, 0.09, 0.14, 'sawtooth', 0.04)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => blip(f, i * 0.09, 0.22)),
  lose: () => [392, 330, 262].forEach((f, i) => blip(f, i * 0.12, 0.2, 'sine')),
  bell: () => [1318, 1318, 1318].forEach((f, i) => blip(f, i * 0.16, 0.12, 'sine', 0.06)),
  join: () => (blip(440, 0, 0.08), blip(660, 0.07, 0.1)),
  /** Arcade coin pickup: two quick bright notes, then a sparkle. */
  coin: () => (blip(988, 0, 0.07, 'square', 0.04), blip(1319, 0.06, 0.16, 'square', 0.04), blip(2637, 0.14, 0.08, 'sine', 0.02)),
};

export type Cue = keyof typeof cues;

export function play(cue: Cue) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    cues[cue]();
  } catch {
    /* audio unavailable – ignore */
  }
}
