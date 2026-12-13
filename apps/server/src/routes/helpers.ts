import type { FastifyRequest } from 'fastify';
import type { ZodType, ZodTypeDef } from 'zod';
import { badRequest, forbidden, unauthorized } from '../lib/errors.js';
import type { UserRow } from '../services/users.js';

export function parse<T>(schema: ZodType<T, ZodTypeDef, unknown>, raw: unknown): T {
  const r = schema.safeParse(raw ?? {});
  if (!r.success) {
    const i = r.error.issues[0]!;
    throw badRequest(i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message);
  }
  return r.data;
}

export function requireUser(req: FastifyRequest): UserRow {
  if (!req.user) throw unauthorized();
  return req.user;
}

/** Social/persistent features need a registered account. */
export function requireAccount(req: FastifyRequest): UserRow {
  const u = requireUser(req);
  if (u.isGuest) throw forbidden('Create a free account to use this feature');
  return u;
}
