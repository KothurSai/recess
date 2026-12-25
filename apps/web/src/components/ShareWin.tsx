import { shareHost, shareLink } from '@/lib/share';
import { useRef, useState } from 'react';
import { getGame, type RoomSnapshot } from '@recess/shared';
import { INKS } from './art/scenes';
import { GameArt } from './GameCover';
import { AvatarArt } from './art/avatars';
import { CHEERS, DEFAULT_CHEERS } from './celebrate/cheers';
import { cheerIndex } from './celebrate/GameCheer';
import { Button } from './ui';
import { sharePicture, svgImage } from '@/lib/picture';
import { useUi } from '@/stores/ui';

/** A poster of the win, made on this device, with a "beat me" link to the game. */
export function ShareWin({ snap, me, streak = 0 }: { snap: RoomSnapshot; me: string; streak?: number }) {
  const art = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useUi((s) => s.toast);
  const meta = getGame(snap.gameId)!.meta;
  const mine = snap.players.find((p) => p.id === me)!;
  const ink = INKS[meta.accent] ?? INKS.blue!;
  const make = async () => {
    setBusy(true);
    try {
      await Promise.all([document.fonts.load('60px Shrikhand'), document.fonts.load('800 60px "Bricolage Grotesque Variable"')]);
      const [scene, face] = await Promise.all([...art.current!.querySelectorAll<SVGSVGElement>(':scope > div > svg, :scope > span > svg')].map((el, i) => svgImage(el, 1000, i ? undefined : '-65.5 -65.5 431 431')));
      const c = Object.assign(document.createElement('canvas'), { width: 1080, height: 1350 });
      const x = c.getContext('2d')!;
      const [K, C] = ['#17204a', '#fff6e0'];
      x.fillStyle = C;
      x.fillRect(0, 0, 1080, 1350);
      const box = (l: number, t: number, w: number, h: number, r: number, fill: string) => { x.beginPath(); x.roundRect(l, t, w, h, r); x.fillStyle = fill; x.fill(); x.lineWidth = 9; x.strokeStyle = K; x.stroke(); };
      box(40, 40, 1000, 1270, 60, ink.bg);
      x.save();
      x.beginPath();
      x.roundRect(45, 45, 990, 1260, 56);
      x.clip();
      x.fillStyle = ink.light;
      x.globalAlpha = 0.4;
      for (let i = 0; i < 24; i++) { x.beginPath(); x.moveTo(540, 760); x.arc(540, 760, 1300, (i * Math.PI) / 12, ((i + 0.5) * Math.PI) / 12); x.fill(); }
      x.globalAlpha = 1;
      if (scene) x.drawImage(scene, 45, 285, 990, 990);
      x.fillStyle = K;
      x.fillRect(45, 1110, 990, 200);
      x.restore();
      const paint = (s: string, y: number, max: number, size: number) => {
        x.font = `${size}px Shrikhand`;
        const fit = Math.min(size, (size * max) / x.measureText(s).width);
        Object.assign(x, { font: `${fit}px Shrikhand`, textAlign: 'center', lineJoin: 'round', strokeStyle: K, lineWidth: fit * 0.22, fillStyle: C });
        x.strokeText(s, 540, y + fit * 0.05);
        x.strokeText(s, 540, y);
        x.fillText(s, 540, y);
      };
      const cheer = (CHEERS[snap.gameId] ?? DEFAULT_CHEERS)[cheerIndex(snap.code + (snap.outcome?.summary ?? ''))]!;
      paint(cheer.text, 210, 880, 150);
      paint(meta.name, 370, 760, 104);
      if (face) { x.save(); x.beginPath(); x.arc(160, 1210, 66, 0, 7); x.clip(); x.drawImage(face, 94, 1144, 132, 132); x.restore(); x.beginPath(); x.arc(160, 1210, 66, 0, 7); x.lineWidth = 6; x.strokeStyle = C; x.stroke(); }
      Object.assign(x, { textAlign: 'left', fillStyle: C, font: '800 54px "Bricolage Grotesque Variable"' });
      x.fillText(`${mine.displayName} won!`, 256, 1200, 480);
      Object.assign(x, { fillStyle: '#ffd23f', font: '700 38px "Bricolage Grotesque Variable"' });
      x.fillText(streak > 1 ? `${streak} in a row. Think you can stop me?` : 'Think you can beat me?', 256, 1254, 480);
      Object.assign(x, { textAlign: 'right', fillStyle: C, font: '62px Shrikhand' });
      x.fillText('Recess', 990, 1218);
      Object.assign(x, { font: '600 26px "Bricolage Grotesque Variable"' });
      x.fillText(shareHost, 990, 1258, 260);
      const url = shareLink(`/games/${meta.id}`);
      const r = await sharePicture(c, `recess-${meta.id}-win.png`, `I won at ${meta.name}!`, `I just won at ${meta.name} on RECESS. Think you can beat me?`, url);
      if (r === 'saved') {
        await navigator.clipboard?.writeText(`I just won at ${meta.name} on RECESS. Think you can beat me? ${url}`).catch(() => undefined);
        toast({ title: 'Win poster saved', body: 'A “beat me” message with the link is on your clipboard.', icon: '📸', tone: 'good' });
      }
    } catch {
      toast({ title: 'Couldn’t make the picture on this browser', tone: 'bad' });
    }
    setBusy(false);
  };
  return (
    <>
      <Button size="lg" variant="secondary" loading={busy} onClick={() => void make()}>Share this win</Button>
      <div ref={art} aria-hidden className="pointer-events-none fixed -left-[9999px] top-0"><GameArt meta={meta} className="size-40" /><span className="block size-20"><AvatarArt avatar={mine.avatar} className="size-full" /></span></div>
    </>
  );
}
