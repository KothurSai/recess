import { describe, expect, it } from 'vitest';
import { containsProfanity, maskProfanity } from './moderation.js';

describe('word filter', () => {
  it('lets real names and words through', () => {
    for (const n of ['Harshit', 'Harshita', 'Kshitij', 'Akshita', 'Rakshit', 'Shital', 'Gandhi', 'Gandharv', 'Brandi', 'Miranda', 'Randhir', 'Sullivan', 'Lundberg', 'Hancock', 'Essex', 'Sai Reddy', 'Lucky', 'Hotshot', 'साई', '★ 007 ★', 'S', 'Chutney'])
      expect(containsProfanity(n), n).toBe(false);
    expect(maskProfanity('Harshit and Kshitij play chess')).toBe('Harshit and Kshitij play chess');
  });
  it('stops the obvious ones, dressed up or not', () => {
    for (const n of ['Gandu', 'GANDU 123', 'gaaandu', 'g a n d u', 'xhamster', 'sh1t', 'you_shit', 'f.u.c.k', 'Madarchod', 'guest_gandu', 'lanja', 'a$$hole'])
      expect(containsProfanity(n), n).toBe(true);
    expect(maskProfanity('oh shit, gandu')).toBe('oh s***, g****');
  });
});
