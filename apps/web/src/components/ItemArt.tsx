import clsx from 'clsx';
import { gearLook, type ShopItem } from '@recess/shared';
import { Die } from '@/games/kit';
import { useMe } from '@/stores/auth';
import { AvatarArt } from './art/avatars';
import { Table } from './Gear';
import { Sticker } from './Sticker';
import { Avatar, PlayerName } from './ui';

const FX: Record<string, string> = { chalk: '💨', marigold: '🌼', sparkler: '🎇', pow: '💥', thunder: '⚡' };
const SOUND: Record<string, string> = { wood: '🪨', tabla: '🥁', arcade: '👾', musicbox: '🎶' };
const SHOW: Record<string, string> = { confetti: '🎊', fireworks: '🎆', emoji: '🍭', chalk: '✏️', crown: '👑' };

/** A tiny board, so a table theme can be judged at a glance. */
export function MiniBoard({ className, marks = [0, null, 1, null, 0, null, 1, null, null], pieces }: { className?: string; marks?: (0 | 1 | null)[]; pieces?: [string | undefined, string | undefined] }) {
  return (
    <svg viewBox="0 0 90 90" className={className} aria-hidden>
      <path d="M31 6V84M59 6V84M6 31H84M6 59H84" stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" />
      {marks.map((m, i) => {
        if (m === null) return null;
        const [x, y] = [17 + (i % 3) * 28, 17 + Math.floor(i / 3) * 28];
        if (pieces?.[m]) return <foreignObject key={i} x={x - 12} y={y - 12} width="24" height="24"><Sticker e={pieces[m]!} size={24} /></foreignObject>;
        return m === 0 ? <path key={i} d={`M${x - 7} ${y - 7}l14 14m0 -14l-14 14`} stroke="#2f63e6" strokeWidth="5" strokeLinecap="round" /> : <circle key={i} cx={x} cy={y} r="8" fill="none" stroke="#e2473f" strokeWidth="5" />;
      })}
    </svg>
  );
}

/** What an item looks like on the shelf. */
export function ItemArt({ item, small }: { item: ShopItem; small?: boolean }) {
  const { data: me } = useMe();
  const s = small ? 40 : 88;
  switch (item.slot) {
    case 'avatar': return <AvatarArt avatar={item.id} className={small ? 'size-12' : 'size-28'} />;
    case 'frame': return <Avatar avatar={me?.avatar ?? 'kite'} size={small ? 34 : 78} frame={item.id} />;
    case 'nameColour': return small ? <PlayerName name="Aa" colour={item.id} className="font-display text-xl" /> : <span className="rounded-xl bg-paper-2 px-4 py-2"><PlayerName name={me?.displayName ?? 'Your name'} colour={item.id} className="line-clamp-1 font-display text-2xl" /></span>;
    case 'dice': return <Die value={6} rollKey={item.id} size={s * 0.85} skin={item.look} />;
    case 'cardBack': return <span className={clsx('block rounded-xl border-2 border-[#17204a]', small ? 'h-10 w-7' : 'h-28 w-20 -rotate-6 shadow-lg', `cardback-${item.look}`)} />;
    case 'gear': { const look = gearLook(item.id)!; return small ? <Sticker e={look.emblem} size={s} /> : <Table look={look} className="relative grid size-full place-items-center overflow-hidden"><Sticker e={look.emblem} size={96} className="transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-115" /></Table>; }
    case 'table': return <span className={clsx('tt grid place-items-center rounded-2xl border-2 border-[var(--edge)]', `tt-${item.look}`, small ? 'size-10' : 'size-[7.2rem] rotate-[-4deg] scale-90 transition-transform duration-300 group-hover:rotate-0 group-hover:scale-95')}>{!small && <span className="tt-mat !p-1.5"><MiniBoard className="size-20" /></span>}</span>;
    case 'plate': return <span className={clsx(`plate plate-${item.look} inline-flex max-w-full items-center gap-2 rounded-2xl border-2`, small ? 'h-7 w-11' : 'py-1.5 pl-1.5 pr-4')}>{!small && <><AvatarArt avatar={me?.avatar ?? 'kite'} className="size-10 shrink-0" /><b className="truncate">{me?.displayName ?? 'Your name'}</b></>}</span>;
    case 'effect': return item.look === 'ink' ? <svg viewBox="0 0 100 100" style={{ width: s, height: s }} aria-hidden><path d="M50 14q9 14 24 8q-4 16 12 24q-14 8 -7 25q-17 -2 -24 13q-10 -13 -26 -6q3 -16 -14 -24q14 -9 7 -25q18 4 28 -15z" fill="#2f63e6" stroke="#17204a" strokeWidth="4" strokeLinejoin="round" /><circle cx="86" cy="22" r="7" fill="#2f63e6" stroke="#17204a" strokeWidth="3" /><ellipse cx="42" cy="40" rx="9" ry="6" fill="#a8c4ff" /></svg> : <Sticker e={FX[item.look] ?? '✨'} size={s} className="transition-transform duration-300 group-hover:scale-125" />;
    case 'sound': return <Sticker e={SOUND[item.look] ?? '🎵'} size={s} />;
    case 'celebration': return <Sticker e={SHOW[item.look] ?? '✨'} size={s} />;
  }
}
