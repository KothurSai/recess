import { useUi } from '@/stores/ui';

export function ThemeToggle() {
  const { theme, setTheme } = useUi();
  const dark = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
  const next = dark ? 'light' : 'dark';
  return (
    <button
      onClick={() => setTheme(next)}
      className="grid size-10 place-items-center rounded-xl text-ink-2 hover:bg-ink/5 hover:text-ink"
      aria-label={dark ? 'Switch to notebook (light) theme' : 'Switch to chalkboard (dark) theme'}
      title={theme === 'system' ? 'Following your system theme' : undefined}
    >
      {dark ? (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z" />
        </svg>
      )}
    </button>
  );
}
