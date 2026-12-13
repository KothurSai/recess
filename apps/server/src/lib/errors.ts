export class HttpError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

export const badRequest = (m: string) => new HttpError(400, m, 'bad_request');
export const unauthorized = (m = 'Please sign in') => new HttpError(401, m, 'unauthorized');
export const forbidden = (m = 'Not allowed') => new HttpError(403, m, 'forbidden');
export const notFound = (m = 'Not found') => new HttpError(404, m, 'not_found');
export const conflict = (m: string) => new HttpError(409, m, 'conflict');

/** Very small profanity mask for chat and display names (not a moderation system). */
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'faggot', 'retard', 'whore', 'slut', 'chutiya', 'madarchod', 'behenchod', 'bhenchod'];
const BLOCKED_RE = new RegExp(BLOCKED.join('|'), 'gi');
export const maskProfanity = (s: string) => s.replace(BLOCKED_RE, (m) => m[0] + '*'.repeat(m.length - 1));
export const containsProfanity = (s: string) => new RegExp(BLOCKED.join('|'), 'i').test(s.replace(/[^a-z]/gi, ''));
