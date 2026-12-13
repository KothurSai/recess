import type { PublicUser } from '@recess/shared';

/** API origin. Empty = same origin (Vite dev proxy or single-service deploy). */
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
      credentials: 'include',
      headers: init.body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
    });
  } catch {
    throw new ApiError(0, 'Can’t reach RECESS. Check your connection and try again.');
  }
  const text = await res.text();
  const data = text ? (JSON.parse(text) as unknown) : {};
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export interface AuthUser extends PublicUser {
  email: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
}

export interface MatchSummary {
  id: string;
  gameId: string;
  summary: string;
  endedAt: string;
  durationSec: number;
  result: 'win' | 'loss' | 'draw';
  score: number;
  xp: number;
  players: { userId: string; name: string; username: string; avatar: string; result: string; score: number }[];
}

export interface FriendEntry extends PublicUser {
  online: boolean;
  roomCode: string | null;
}
