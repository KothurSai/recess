import { avatarEmoji } from '@recess/shared';
import { Avatar, Button } from './ui';
import { useUi } from '@/stores/ui';

export interface IdInfo { name: string; username: string; avatar: string; frame?: string | null; level: number; into: number; needed: number; played: number; wins: number; streak: number; cards: number; total: number }

/** Bars like the ones on a real card, worked out from the username so they never change. */
const bars = (seed: string) => {
  let h = 7;
  return Array.from({ length: 34 }, (_, i) => ((h = (h * 31 + seed.charCodeAt(i % seed.length) + i) % 9973), 1 + (h % 4)));
};

/** Your school ID, made of what you've done here. */
export function IdCard({ who, share }: { who: IdInfo; share?: boolean }) {
  const toast = useUi((s) => s.toast);
  return (
    <div className="space-y-3">
      <article aria-label="Your school ID" className="panel relative overflow-hidden">
        <header className="flex items-center justify-between border-b-2 border-[var(--edge)] bg-[#e2473f] px-4 py-2 text-[#fff6e0]">
          <p className="font-poster text-xl leading-none">Recess School</p>
          <span aria-hidden className="h-2.5 w-12 rounded-full border-2 border-[#17204a] bg-paper" />
        </header>
        <div className="flex items-center gap-4 p-4">
          <span className="grid size-24 shrink-0 place-items-center rounded-2xl border-2 border-[var(--edge)] bg-paper-3"><Avatar avatar={who.avatar} size={74} frame={who.frame} /></span>
          <div className="min-w-0 flex-1">
            <p className="headline line-clamp-2 font-display text-2xl font-extrabold">{who.name}</p>
            <p className="truncate text-sm text-ink-3">@{who.username}</p>
            <p className="mt-2 flex items-baseline justify-between text-sm font-semibold"><span>Class {who.level}</span><span className="text-ink-3">{who.into}/{who.needed} XP</span></p>
            <div className="mt-1 h-3 overflow-hidden rounded-full border-2 border-[var(--edge)] bg-paper-3" role="progressbar" aria-valuenow={who.into} aria-valuemax={who.needed} aria-label="XP to next level"><div className="h-full bg-hi" style={{ width: `${(who.into / who.needed) * 100}%` }} /></div>
          </div>
        </div>
        <dl className="grid grid-cols-4 border-t-2 border-rule text-center">
          {([['Played', who.played], ['Won', who.wins], ['Streak', who.streak], ['Cards', `${who.cards}/${who.total}`]] as const).map(([l, v]) => <div key={l} className="px-1 py-2.5"><dd className="font-display text-2xl font-extrabold leading-none">{v}</dd><dt className="mt-1 text-xs text-ink-3">{l}</dt></div>)}
        </dl>
        <div aria-hidden className="flex h-7 items-stretch gap-[2px] px-4 pb-3">{bars(who.username).map((w, i) => <span key={i} className="bg-ink" style={{ flexGrow: w, opacity: i % 2 ? 0 : 1 }} />)}</div>
      </article>
      {share && (
        <Button size="sm" variant="secondary" className="w-full" onClick={() => void saveCard(who).then((r) => r === 'saved' && toast({ title: 'ID card saved as a picture', tone: 'good' }), () => toast({ title: 'Couldn’t make the picture on this browser', tone: 'bad' }))}>
          Share my ID card
        </Button>
      )}
    </div>
  );
}

/** Draws the card as a picture on this device and hands it to the share sheet, or saves it. */
async function saveCard(who: IdInfo): Promise<'shared' | 'saved' | 'cancelled'> {
  await Promise.all([document.fonts.load('60px Shrikhand'), document.fonts.load('800 60px "Bricolage Grotesque Variable"')]);
  const [W, H] = [1080, 1080];
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = c.getContext('2d')!;
  const [INK, CREAM] = ['#17204a', '#fff6e0'];
  const box = (l: number, t: number, w: number, h: number, r: number, fill: string, edge = 7) => {
    x.beginPath();
    x.roundRect(l, t, w, h, r);
    x.fillStyle = fill;
    x.fill();
    if (edge) Object.assign(x, { strokeStyle: INK, lineWidth: edge }), x.stroke();
  };
  const text = (s: string, l: number, t: number, font: string, fill = INK, align: CanvasTextAlign = 'left', max?: number) => {
    Object.assign(x, { font, fillStyle: fill, textAlign: align });
    x.fillText(s, l, t, max);
  };
  const painted = (s: string, l: number, t: number, size: number) => {
    Object.assign(x, { font: `${size}px Shrikhand`, textAlign: 'center', lineJoin: 'round', strokeStyle: INK, lineWidth: size * 0.2 });
    x.strokeText(s, l, t + size * 0.05);
    x.strokeText(s, l, t);
    x.fillStyle = CREAM;
    x.fillText(s, l, t);
  };
  const D = '"Bricolage Grotesque Variable"';
  x.fillStyle = '#2f63e6';
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#4a7bf4';
  for (let i = 0; i < 36; i++) {
    const a = (i * 10 * Math.PI) / 180;
    x.beginPath();
    x.moveTo(W / 2, H * 0.55);
    x.arc(W / 2, H * 0.55, 1200, a, a + (5 * Math.PI) / 180);
    x.fill();
  }
  painted('Recess', W / 2, 165, 130);
  box(90, 262, 900, 640, 44, INK);
  box(90, 246, 900, 640, 44, '#ffffff');
  x.save();
  x.beginPath();
  x.roundRect(94, 250, 892, 632, 40);
  x.clip();
  x.fillStyle = '#e2473f';
  x.fillRect(90, 246, 900, 104);
  x.restore();
  text('School ID', 130, 318, '50px Shrikhand', CREAM);
  box(130, 390, 240, 240, 34, '#ffd83f');
  text(avatarEmoji(who.avatar), 250, 560, '150px sans-serif', INK, 'center');
  text(who.name, 410, 470, `800 68px ${D}`, INK, 'left', 540);
  text(`@${who.username}`, 410, 522, `500 34px ${D}`, '#66709a', 'left', 540);
  text(`Class ${who.level}`, 410, 602, `800 50px ${D}`);
  const from = 410 + x.measureText(`Class ${who.level}`).width + 26;
  box(from, 566, 950 - from, 38, 19, '#e6ecf7', 5);
  if (who.into > 0) box(from, 566, Math.max(38, (950 - from) * (who.into / who.needed)), 38, 19, '#ffd83f', 5);
  ([['Played', who.played], ['Won', who.wins], ['Streak', who.streak], ['Cards', `${who.cards}/${who.total}`]] as const).forEach(([l, v], i) => {
    text(String(v), 212 + i * 219, 762, `800 78px ${D}`, INK, 'center', 205);
    text(l, 212 + i * 219, 812, `500 32px ${D}`, '#66709a', 'center');
  });
  text('Childhood games, live with friends', W / 2, 985, `800 44px ${D}`, CREAM, 'center');
  text(location.host, W / 2, 1035, `600 34px ${D}`, CREAM, 'center');
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
  const file = new File([blob], `recess-id-${who.username}.png`, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My RECESS ID' });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'saved';
}
