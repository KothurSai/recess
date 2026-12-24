import { useEffect } from 'react';
import { useUi } from '@/stores/ui';
import { useRoom } from '@/stores/room';

const EVERY_MIN = 90;

/** After an hour and a half on screen, suggest a break, once, and never in the middle of a game. */
export function WaterBreak() {
  const toast = useUi((s) => s.toast);
  useEffect(() => {
    let minutes = 0;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      minutes++;
      if (minutes < EVERY_MIN || useRoom.getState().snap?.status === 'playing') return;
      minutes = 0;
      toast({ title: 'Water break?', body: 'You’ve been here an hour and a half. Stretch, sip, come back. Everything keeps.', icon: '🥤' });
    }, 60_000);
    return () => clearInterval(t);
  }, [toast]);
  return null;
}
