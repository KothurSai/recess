import type { BotLevel } from '@recess/shared';
import { create } from 'zustand';
import { setSoundEnabled, setVoiceEnabled } from '@/lib/sound';

export type Theme = 'system' | 'light' | 'dark';

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: 'info' | 'good' | 'bad';
  /** A sticker to lead with. */
  icon?: string;
  action?: { label: string; href: string };
}

interface UiState {
  theme: Theme;
  sound: boolean;
  /** The announcer. */
  voice: boolean;
  /** "You're still in a game": which one, and what to do once they've left it. */
  /** Asking how strong a bot should be. */
  botPick: { title: string; go(level: BotLevel): void } | null;
  setBotPick(p: UiState['botPick']): void;
  busy: { code: string; gameId: string; retry(): void } | null;
  bugOpen: boolean;
  toasts: Toast[];
  setTheme(t: Theme): void;
  setSound(v: boolean): void;
  setVoice(v: boolean): void;
  setBusy(b: UiState['busy']): void;
  setBugOpen(v: boolean): void;
  toast(t: Omit<Toast, 'id' | 'tone'> & { tone?: Toast['tone'] }): void;
  dismiss(id: number): void;
}

const read = <T,>(k: string, d: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : (JSON.parse(v) as T);
  } catch {
    return d;
  }
};

export function applyTheme(t: Theme) {
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector<HTMLMetaElement>('meta[name=theme-color]')?.setAttribute('content', dark ? '#1F3A33' : '#F3F6FB');
}

let nextId = 1;

export const useUi = create<UiState>((set, get) => {
  const sound = read('recess-sound', true);
  setSoundEnabled(sound);
  const voice = read('recess-voice', true);
  setVoiceEnabled(voice);
  return {
    theme: (localStorage.getItem('recess-theme') as Theme | null) ?? 'dark',
    sound,
    voice,
    botPick: null,
    setBotPick: (botPick) => set({ botPick }),
    busy: null,
    bugOpen: false,
    toasts: [],
    setVoice(v) {
      localStorage.setItem('recess-voice', JSON.stringify(v));
      setVoiceEnabled(v);
      set({ voice: v });
    },
    setBusy: (busy) => set({ busy }),
    setBugOpen: (bugOpen) => set({ bugOpen }),
    setTheme(theme) {
      localStorage.setItem('recess-theme', theme);
      applyTheme(theme);
      set({ theme });
    },
    setSound(v) {
      localStorage.setItem('recess-sound', JSON.stringify(v));
      setSoundEnabled(v);
      set({ sound: v });
    },
    toast(t) {
      const id = nextId++;
      set({ toasts: [...get().toasts.slice(-3), { tone: 'info', ...t, id }] });
      setTimeout(() => get().dismiss(id), t.action ? 9000 : 4500);
    },
    dismiss(id) {
      set({ toasts: get().toasts.filter((t) => t.id !== id) });
    },
  };
});

if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (useUi.getState().theme === 'system') applyTheme('system');
  });
}
