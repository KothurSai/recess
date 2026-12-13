import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { Modal } from './ui';

interface Note { id: string; kind: string; title: string; body: string; data: { code?: string }; readAt: string | null; createdAt: string }

export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['notifications'], queryFn: () => api<{ notifications: Note[]; unread: number }>('/api/notifications'), refetchInterval: 60_000 });
  const unread = data?.unread ?? 0;
  const show = async () => {
    setOpen(true);
    if (unread) {
      await api('/api/notifications/read', { body: {} });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    }
  };
  return (
    <>
      <button onClick={show} className="relative grid size-10 place-items-center rounded-xl text-ink-2 hover:bg-ink/5 hover:text-ink" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4" />
        </svg>
        {unread > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-4 place-items-center rounded-full bg-margin px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Notifications">
        {!data?.notifications.length ? (
          <p className="text-ink-2">Nothing yet. Friend requests, invites and achievements show up here.</p>
        ) : (
          <ul className="-mx-2 space-y-1">
            {data.notifications.map((n) => (
              <li key={n.id} className={clsx('rounded-xl px-2 py-2', !n.readAt && 'bg-hi/30')}>
                <p className="font-semibold">{n.title}</p>
                {n.kind === 'invite' && n.data.code ? (
                  <Link to={`/r/${n.data.code}`} onClick={() => setOpen(false)} className="text-sm font-semibold underline decoration-2 underline-offset-4">
                    Join room {n.data.code}
                  </Link>
                ) : n.kind === 'friend-request' ? (
                  <Link to="/friends" onClick={() => setOpen(false)} className="text-sm font-semibold underline decoration-2 underline-offset-4">
                    See request
                  </Link>
                ) : (
                  n.body && <p className="text-sm text-ink-2">{n.body}</p>
                )}
                <p className="mt-0.5 text-xs text-ink-3">{new Date(n.createdAt).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
