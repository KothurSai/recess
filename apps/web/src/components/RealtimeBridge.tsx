import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ACHIEVEMENTS, gearFor, getGame } from '@recess/shared';
import { connectSocket, emit, getSocket, useSocketEpoch } from '@/lib/socket';
import { play, say } from '@/lib/sound';
import { setCachedBalance } from '@/lib/economy';
import { meKey, useMe } from '@/stores/auth';
import type { AuthUser } from '@/lib/api';
import { useRoom } from '@/stores/room';
import { useUi } from '@/stores/ui';
import { useMoments } from '@/stores/moments';
import { splitIcon } from '@/components/Sticker';

/** Owns the socket lifecycle and routes server events into stores, toasts and navigation. */
export function RealtimeBridge() {
  const { data: user } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const epoch = useSocketEpoch((s) => s.n);

  useEffect(() => {
    if (!user || user.suspension) return;
    const s = connectSocket();
    const room = useRoom.getState();
    const toast = useUi.getState().toast;

    const onConnect = async () => {
      room.setConnected(true);
      // Re-attach to whatever room the server thinks we're in (refresh / reconnect).
      const res = await emit<{ code: string | null; chat?: [] }>('room:sync');
      if (res.ok && res.data?.chat) useRoom.getState().setChat(res.data.chat);
    };
    let retry: ReturnType<typeof setTimeout> | undefined;
    const onDisconnect = (why: string) => {
      useRoom.getState().setConnected(false);
      if (why !== 'io server disconnect') return;
      // The server ended this sign-in (signed out elsewhere, suspended…) or replaced it. Find out which.
      retry = setTimeout(async () => {
        await qc.refetchQueries({ queryKey: meKey });
        const me = qc.getQueryData<AuthUser | null>(meKey);
        if (me && !me.suspension && getSocket() === s) s.connect();
        else if (!me) useRoom.getState().clear();
      }, 400);
    };
    const onConnectError = (e: Error) => {
      if (e.message === 'unauthorized' || e.message === 'suspended') void qc.invalidateQueries({ queryKey: ['me'] });
      if (e.message === 'too many connections') toast({ title: 'RECESS is open in too many tabs', body: 'Close a few and reload this one.', tone: 'bad' });
    };

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('connect_error', onConnectError);
    s.on('room:state', (snap) => useRoom.getState().apply(snap));
    s.on('room:chat', (m) => useRoom.getState().addChat(m));
    s.on('room:closed', ({ reason }) => {
      useRoom.getState().clear();
      if (window.location.pathname.startsWith('/r/')) navigate('/home');
      toast({ title: 'Room closed', body: reason });
    });
    s.on('room:kicked', ({ reason }) => {
      useRoom.getState().clear();
      toast({ title: reason, tone: 'bad' });
      navigate('/home');
    });
    s.on('queue:status', (q) => useRoom.getState().setQueue(q));
    s.on('queue:matched', ({ code }) => {
      useRoom.getState().setQueue(null);
      play('bell');
      say('ui/matched', { after: 300 });
      navigate(`/r/${code}`);
    });
    s.on('invite:received', ({ from, code, gameId }) => {
      play('join');
      toast({ title: `${from.displayName} invited you`, icon: '🎮', body: getGame(gameId)?.meta.name ?? 'a game', action: { label: 'Join', href: `/r/${code}` } });
    });
    s.on('presence:update', () => qc.invalidateQueries({ queryKey: ['friends'] }));
    s.on('match:reward', (r) => {
      if (r.mastery) useMoments.getState().push({ kind: 'mastery', title: r.mastery.tier, icon: gearFor(r.mastery.game).find((i) => i.mastery)?.look.split('|')[0] ?? '🎖️', body: `${getGame(r.mastery.game)?.meta.name}${r.mastery.item ? `. You earned “${r.mastery.item}”` : ''}` });
      useRoom.getState().setReward(r);
      setCachedBalance(qc, r.balance);
      qc.invalidateQueries({ queryKey: ['wallet'] });
    });
    s.on('wallet:changed', ({ balance }) => setCachedBalance(qc, balance));
    s.on('room:reaction', (r) => useRoom.getState().addReaction(r));
    s.on('notify', (n) => {
      const [icon, title] = splitIcon(n.title);
      if (n.kind === 'achievement') useMoments.getState().push({ kind: 'badge', title, icon: icon ?? '🏅', body: ACHIEVEMENTS.find((a) => a.name === title)?.description });
      else if (n.kind === 'level-up') useMoments.getState().push({ kind: 'level', title, icon: '🚀', body: n.body });
      else {
        play('join');
        toast({ title: n.title, body: n.body, icon: icon ?? { 'friend-request': '🤝', 'friend-accepted': '🎉', info: undefined }[n.kind], tone: 'info' });
      }
      qc.invalidateQueries({ queryKey: ['notifications'] });
      if (n.kind.startsWith('friend')) qc.invalidateQueries({ queryKey: ['friends'] });
    });
    if (s.connected) void onConnect();

    return () => {
      clearTimeout(retry);
      s.removeAllListeners();
    };
  }, [user?.id, !!user?.suspension, epoch, navigate, qc]); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh stats/history after a match finishes.
  const matchId = useRoom((s) => s.snap?.matchId);
  useEffect(() => {
    if (!matchId) return;
    for (const k of ['dashboard', 'profile', 'matches', 'leaderboards', 'me']) qc.invalidateQueries({ queryKey: [k] });
  }, [matchId, qc]);

  return null;
}
