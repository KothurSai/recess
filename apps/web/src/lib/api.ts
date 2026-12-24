import type { PublicUser } from '@recess/shared';

/** API origin. Empty = same origin (Vite dev proxy or single-service deploy). */
export const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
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
  // A sleeping or restarting host answers with its own HTML page instead of our JSON.
  if ([502, 503, 504].includes(res.status)) throw new ApiError(res.status, 'RECESS is waking up. Give it a minute and try again.');
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(503, 'RECESS is waking up. Give it a minute and try again.');
  }
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? `Request failed (${res.status})`, (data as { code?: string }).code);
  return data as T;
}

export interface AuthUser extends PublicUser {
  email: string | null;
  hasPassword: boolean;
  googleLinked: boolean;
  role: 'player' | 'moderator' | 'admin';
  twoStep: boolean;
  suspension: { until: string; permanent: boolean; reason: string } | null;
  mutedUntil: string | null;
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
  /** Can be watched again (only by the people who played). */
  replay?: boolean;
  /** Names of any bots at the table. */
  bots?: string[];
  players: { userId: string; name: string; username: string; avatar: string; result: string; score: number }[];
}

export interface FriendEntry extends PublicUser { /** Days in a row you've played together. */ streak?: number;
  online: boolean;
  roomCode: string | null;
}
