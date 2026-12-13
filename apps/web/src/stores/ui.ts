import { create } from 'zustand';
import { setSoundEnabled } from '@/lib/sound';

export type Theme = 'system' | 'light' | 'dark';

export interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: 'info' | 'good' | 'bad';
  action?: { label: string; href: string };
}

interface UiState {
  theme: Theme;
  sound: boolean;
  toasts: Toast[];
  setTheme(t: Theme): void;
  setSound(v: boolean): void;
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
}

let nextId = 1;

export const useUi = create<UiState>((set, get) => {
  const sound = read('recess-sound', true);
  setSoundEnabled(sound);
  return {
    theme: (localStorage.getItem('recess-theme') as Theme | null) ?? 'system',
    sound,
    toasts: [],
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
