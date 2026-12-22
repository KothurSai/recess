/**
 * Tiny blocklist used to mask chat and reject custom prompts. Not a moderation system —
 * just a floor so obviously abusive words don't appear in rooms by default.
 */
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'faggot', 'retard', 'whore', 'slut', 'chutiya', 'madarchod', 'behenchod', 'bhenchod', 'randi', 'bhosdi'];
const BLOCKED_RE = new RegExp(BLOCKED.join('|'), 'gi');

export const maskProfanity = (s: string) => s.replace(BLOCKED_RE, (m) => m[0] + '*'.repeat(m.length - 1));
export const containsProfanity = (s: string) => new RegExp(BLOCKED.join('|'), 'i').test(s.replace(/[^a-z]/gi, ''));
