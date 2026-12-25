import { z } from 'zod';
import { containsProfanity } from '../lib/errors.js';

/**
 * Two kinds of name. The @username is unique and never changes hands: it's who you are. The display name is
 * only what others see; any number of players may share one, and rooms number the copies ("Sai", "Sai (2)").
 */

/** For comparing names: letters, digits and symbols only, lower case. */
export const nameKey = (s: string) => s.normalize('NFKC').replace(/[\s_.'-]+/g, '').toLowerCase();
/** Tidy a name: no control, invisible or direction-flipping characters (emoji joiners stay), no runs of spaces. */
export const cleanName = (s: string) =>
  s.normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cs}\p{Co}\p{Cn}]/gu, '').replace(/(?!\u200d)\p{Cf}/gu, '').trim();

/** Names that would pass for the people running the site. Everything else is allowed. */
const STAFF = new Set(['recess', 'admin', 'administrator', 'moderator', 'mod', 'system', 'support', 'official', 'staff']);
export const soundsLikeStaff = (name: string) => STAFF.has(nameKey(name));

export const displayNameSchema = z
  .string()
  .max(200)
  .transform(cleanName)
  .pipe(
    z
      .string()
      .min(1, 'Type a name')
      .max(24, 'Names can be up to 24 characters')
      .regex(/[\p{L}\p{N}\p{S}\p{P}]/u, 'Use at least one letter, number or emoji')
      // Stacks of accents spill over the whole screen.
      .refine((s) => !/\p{M}{4,}/u.test(s), 'That name has too many marks on one letter')
      .refine((s) => !containsProfanity(s), 'Please pick a friendlier name')
      .refine((s) => !soundsLikeStaff(s), 'That name is kept for the Recess team. Please pick another.'),
  );

/** A usable display name from one we were given (Google sign-in). */
export function fitDisplayName(name: string): string {
  const r = displayNameSchema.safeParse(Array.from(cleanName(name)).slice(0, 20).join(''));
  return r.success ? r.data : 'Player';
}

/** The name to show in a room: the player's own, numbered if someone there already has it. */
export function nameAmong(name: string, others: string[]): string {
  const taken = new Set(others.map(nameKey));
  if (!taken.has(nameKey(name))) return name;
  for (let n = 2; ; n++) if (!taken.has(nameKey(`${name} (${n})`))) return `${name} (${n})`;
}
