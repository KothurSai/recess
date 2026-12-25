import { randomInt, timingSafeEqual } from 'node:crypto';
import type { Deps } from '../context.js';
import { newToken, sha256 } from '../lib/crypto.js';
import { HttpError } from '../lib/errors.js';

/**
 * Six-digit codes sent by email. A code belongs to one unfinished sign-in or sign-up, held under a random
 * ticket that only that browser has (an httpOnly cookie). It lasts 10 minutes, allows 5 tries and works once.
 */
export type Pending =
  | { kind: 'login'; userId: string; email: string }
  | { kind: 'register'; email: string; username: string; displayName: string; avatar?: string; passwordHash: string; guestId: string | null };
interface Held { code: string; pending: Pending }

export const CODE_MINUTES = 10;
const TTL = CODE_MINUTES * 60;
const TRIES = 5;
const PER_HOUR = 6;
const RESEND_SECONDS = 30;
const slot = (ticket: string) => `mailcode:${sha256(ticket)}`;
const expired = () => new HttpError(401, 'That took too long, or too many tries. Start again.', 'ticket');

/** On when the owner asked for it and there's a way to send mail: never lock everyone out by accident. */
export const emailCodesOn = (deps: Pick<Deps, 'cfg' | 'mailer'>) => deps.cfg.EMAIL_CODES && deps.mailer.configured;

/** r•••@gmail.com: enough to recognise your own address. */
export const maskEmail = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, '$1•••$2');

async function send(deps: Deps, ticket: string, pending: Pending, log: (err: string) => void) {
  // Whoever asks, one address gets only a few of these: the mail quota is small, and nobody wants to be flooded.
  if ((await deps.store.incr(`mailcode:to:${sha256(pending.email)}`, 3600)) > PER_HOUR) throw new HttpError(429, 'We’ve sent a lot of codes to that address. Try again in an hour.');
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  await deps.store.set(slot(ticket), JSON.stringify({ code: sha256(`${ticket}:${code}`), pending } satisfies Held), TTL);
  const why = pending.kind === 'login' ? 'to sign in' : 'to confirm your email and finish making your account';
  try {
    await deps.mailer.send(
      pending.email,
      `${code} is your Recess code`,
      `Your code ${why}:\n\n    ${code}\n\nIt works for ${CODE_MINUTES} minutes. Recess will never ask you to send it to anyone.\n\n${
        pending.kind === 'login' ? 'If this wasn’t you, someone knows your password. Change it in Recess under Settings.' : 'If this wasn’t you, ignore this email and no account will be made.'}`,
    );
  } catch (e) {
    log((e as Error).message);
    throw new HttpError(503, 'We couldn’t send your code just now. Please try again in a few minutes.', 'mail');
  }
}

export async function openEmailTicket(deps: Deps, pending: Pending, log: (err: string) => void): Promise<string> {
  const ticket = newToken();
  await send(deps, ticket, pending, log);
  await deps.store.incr(`${slot(ticket)}:wait`, RESEND_SECONDS);
  return ticket;
}

async function held(deps: Deps, ticket: string | undefined): Promise<Held> {
  const raw = ticket && ticket.length <= 100 ? await deps.store.get(slot(ticket)) : null;
  if (!raw) throw expired();
  return JSON.parse(raw) as Held;
}

export async function resendEmailCode(deps: Deps, ticket: string | undefined, log: (err: string) => void) {
  const { pending } = await held(deps, ticket);
  if ((await deps.store.incr(`${slot(ticket!)}:wait`, RESEND_SECONDS)) > 1) throw new HttpError(429, 'Give it half a minute before asking for another.');
  await send(deps, ticket!, pending, log);
}

/** Returns what the code was for, once. Tries are counted for the whole ticket, resends included. */
export async function redeemEmailCode(deps: Deps, ticket: string | undefined, code: string): Promise<Pending> {
  const h = await held(deps, ticket);
  const k = slot(ticket!);
  if ((await deps.store.incr(`${k}:tries`, TTL)) > TRIES) {
    await deps.store.del(k);
    throw expired();
  }
  if (!timingSafeEqual(Buffer.from(sha256(`${ticket}:${code}`)), Buffer.from(h.code))) throw new HttpError(401, 'That code isn’t right. Use the newest email.', 'code');
  if ((await deps.store.incr(`${k}:used`, TTL)) > 1) throw expired();
  await deps.store.del(k);
  return h.pending;
}
