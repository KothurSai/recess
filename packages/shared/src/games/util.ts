import type { ZodType } from 'zod';
import { GameError } from '../engine.js';

/** Parse untrusted input with a zod schema, converting failures to GameError. */
export function parseWith<T>(schema: ZodType<T, unknown>, raw: unknown): T {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    throw new GameError(issue ? `Invalid ${issue.path.join('.') || 'input'}: ${issue.message}` : 'Invalid input');
  }
  return r.data;
}

export const nameOf = (names: Record<string, string>, id: string) => names[id] ?? 'Player';
