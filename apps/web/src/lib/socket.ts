import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import type { Ack, ClientEvent, ClientPayload, ServerToClient } from '@recess/shared';
import { API_URL } from './api';

type ClientSocket = Socket<ServerToClient, Record<string, (...a: unknown[]) => void>>;

let socket: ClientSocket | null = null;

/** Goes up whenever the socket is thrown away, so its owner opens a new one (same player, new sign-in). */
export const useSocketEpoch = create(() => ({ n: 0 }));

/** Single shared socket, created after sign-in (the session cookie authenticates it). */
export function getSocket(): ClientSocket {
  if (!socket) {
    socket = io(API_URL || undefined, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      // Without this, a network that blocks WebSockets (some college/office firewalls) never falls back.
      tryAllTransports: true,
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
  useSocketEpoch.setState((s) => ({ n: s.n + 1 }));
}

/** Resolves true once connected, or false after `ms`. Polls, because RealtimeBridge clears all socket listeners. */
async function whenConnected(s: ClientSocket, ms: number): Promise<boolean> {
  const end = Date.now() + ms;
  while (!s.connected && Date.now() < end) await new Promise((r) => setTimeout(r, 100));
  return s.connected;
}

/**
 * Starting a game is often the first click after the page loads, before the live connection is up
 * (seconds, if the server was asleep). These wait for it. Moves in a game never do: a late move is
 * worse than a refused one.
 */
const WAITS_FOR_CONNECTION: ReadonlySet<ClientEvent> = new Set<ClientEvent>(['room:create', 'queue:join']);
const CONNECT_WAIT_MS = 20_000;

/** Emit with acknowledgement + timeout. Resolves with the server's Ack. */
export async function emit<T = unknown, E extends ClientEvent = ClientEvent>(event: E, payload?: ClientPayload<E>, timeoutMs = 8000): Promise<Ack<T>> {
  const s = getSocket();
  if (!s.connected && !(WAITS_FOR_CONNECTION.has(event) && (await whenConnected(s, CONNECT_WAIT_MS)))) {
    return { ok: false, error: 'You’re offline — reconnecting…' };
  }
  return new Promise((resolve) => {
    s.timeout(timeoutMs).emit(event, payload ?? {}, (err: Error | null, res: Ack<T>) => {
      resolve(err ? { ok: false, error: 'The server took too long to answer. Try again.' } : res);
    });
  });
}

export const newActionId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
