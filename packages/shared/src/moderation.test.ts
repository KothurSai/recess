import { describe, expect, it } from 'vitest';
import { containsProfanity, maskProfanity } from './moderation.js';

describe('word filter', () => {
  it('lets real names and words through', () => {
    for (const n of ['Harshit', 'Harshita', 'Kshitij', 'Akshita', 'Rakshit', 'Shital', 'Gandhi', 'Gandharv', 'Brandi', 'Miranda', 'Randhir', 'Sullivan', 'Lundberg', 'Hancock', 'Essex', 'Sai Reddy', 'Lucky', 'Hotshot', 'साई', '★ 007 ★', 'S', 'Chutney'])
      expect(containsProfanity(n), n).toBe(false);
    expect(maskProfanity('Harshit and Kshitij play chess')).toBe('Harshit and Kshitij play chess');
  });
  it('never joins separate words to find something', () => {
    for (const n of ['a teacher who reads aloud', 'who really knows', 'who-reads', 'the bus lut', 'this hit the wall', 'push it', 'as shole', 'I a m here', 'Wish it was Sunday', 'mic under the table', 'as u r', 'e.g. a b c song', 'Class 10 A B C', 'is he at home? who rested?', 'Who remembers the rules', 'has hit a six', 'bus lute'])
      expect(containsProfanity(n), n).toBe(false);
    expect(maskProfanity('who reads this hit book')).toBe('who reads this hit book');
  });
  it('stops the obvious ones, dressed up or not', () => {
    for (const n of ['Gandu', 'GANDU 123', 'gaaandu', 'g a n d u', 'xhamster', 'sh1t', 'you_shit', 'f.u.c.k', 'Madarchod', 'guest_gandu', 'lanja', 'a$$hole', 'f u c k', 'oh f u c k you', 'fu_ck', 's h i t happens', 'wh0re', 'you are a bitch', 'motherfucker'])
      expect(containsProfanity(n), n).toBe(true);
    expect(maskProfanity('oh shit, gandu')).toBe('oh s***, g****');
  });
});
