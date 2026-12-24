import clsx from 'clsx';

/**
 * Die-cut stickers: one consistent set of pictures instead of whatever emoji the device has.
 * Files are in public/stickers, named by code point (made by scripts/stickers.py).
 */
export const stickerUrl = (e: string) => `/stickers/${[...e].filter((c) => c !== '\ufe0f').map((c) => c.codePointAt(0)!.toString(16)).join('-')}.svg`;

export function Sticker({ e, size = 24, className }: { e: string; size?: number; className?: string }) {
  return <img src={stickerUrl(e)} alt="" width={size} height={size} draggable={false} loading="lazy" className={clsx('inline-block shrink-0 select-none', className)} style={{ width: size, height: size }} />;
}

/** The same sticker inside an SVG board, centred on x,y. */
export const Mark = ({ e, s, x = 0, y = 0 }: { e: string; s: number; x?: number; y?: number }) => <image href={stickerUrl(e)} x={x - s / 2} y={y - s / 2} width={s} height={s} style={{ pointerEvents: 'none' }} />;

/** Titles saved as "🏅 First Victory": the picture and the words. */
export function splitIcon(title: string): [string | null, string] {
  const m = /^(\p{Extended_Pictographic}[\u200d\ufe0f\p{Extended_Pictographic}]*)\s+(.+)$/u.exec(title);
  return m ? [m[1]!, m[2]!] : [null, title];
}
