import { io, type Socket } from 'socket.io-client';
import type { Ack, ClientEvent, ClientPayload, ServerToClient } from '@recess/shared';
import { API_URL } from './api';

type ClientSocket = Socket<ServerToClient, Record<string, (...a: unknown[]) => void>>;

let socket: ClientSocket | null = null;

/** Single shared socket, created after sign-in (the session cookie authenticates it). */
export function getSocket(): ClientSocket {
  if (!socket) {
    socket = io(API_URL || undefined, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
      autoConnect: false,
    }) as ClientSocket;
  }
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

/** Emit with acknowledgement + timeout. Resolves with the server's Ack. */
export function emit<T = unknown, E extends ClientEvent = ClientEvent>(event: E, payload?: ClientPayload<E>, timeoutMs = 8000): Promise<Ack<T>> {
  const s = getSocket();
  return new Promise((resolve) => {
    if (!s.connected) {
      resolve({ ok: false, error: 'You’re offline — reconnecting…' });
      return;
    }
    s.timeout(timeoutMs).emit(event, payload ?? {}, (err: Error | null, res: Ack<T>) => {
      resolve(err ? { ok: false, error: 'The server took too long to answer. Try again.' } : res);
    });
  });
}

export const newActionId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
