import clsx from 'clsx';
import { BOT_LEVELS, type BotLevel } from '@recess/shared';
import { useUi } from '@/stores/ui';
import { Modal } from './ui';
import { Sticker } from './Sticker';

export const LEVEL_NAME: Record<BotLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const LEVEL_NOTE: Record<BotLevel, string> = { easy: 'Slow to spot things. Good for learning the game.', medium: 'Plays well, slips up now and then.', hard: 'Hardly ever makes a mistake.' };
const LEVEL_ICON: Record<BotLevel, string> = { easy: '🪁', medium: '🎯', hard: '🔥' };

/** Shown before every game against a bot. */
export function BotLevelDialog() {
  const pick = useUi((s) => s.botPick);
  const close = () => useUi.getState().setBotPick(null);
  return (
    <Modal open={!!pick} onClose={close} title={pick?.title ?? 'Choose a level'}>
      <div className="space-y-2.5">
        {BOT_LEVELS.map((l) => (
          <button
            key={l}
            onClick={() => {
              close();
              pick?.go(l);
            }}
            className="press flex w-full items-center gap-4 rounded-2xl bg-paper-3 p-3.5 text-left"
          >
            <Sticker e={LEVEL_ICON[l]} size={44} />
            <span>
              <span className="block font-display text-2xl font-extrabold leading-tight">{LEVEL_NAME[l]}</span>
              <span className="block text-ink-2">{LEVEL_NOTE[l]}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

/** The level switch in a lobby with bots. */
export function BotLevelPick({ level, onPick }: { level?: BotLevel; onPick(l: BotLevel): void }) {
  return (
    <div className="flex gap-1 rounded-xl bg-paper-3 p-1" role="radiogroup" aria-label="Bot level">
      {BOT_LEVELS.map((l) => (
        <button key={l} role="radio" aria-checked={level === l} onClick={() => onPick(l)} className={clsx('h-9 flex-1 rounded-lg px-3 text-sm font-bold', level === l ? 'bg-hi text-hi-ink' : 'text-ink-2 hover:text-ink')}>{LEVEL_NAME[l]}</button>
      ))}
    </div>
  );
}
