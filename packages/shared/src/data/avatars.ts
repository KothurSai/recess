/**
 * Avatars are characters made from the things we played with. The drawings live in the web app
 * (components/art/avatars.tsx); this is the list everyone agrees on.
 */
export const AVATARS = [
  'kite', 'marble', 'top', 'dice', 'chalk', 'duster', 'tiffin', 'bell', 'ball', 'plane',
  'pencil', 'pawn', 'yoyo', 'queen', 'shuttle', 'stones', 'compass', 'inkpot', 'slinky', 'catapult',
] as const;
export type AvatarId = (typeof AVATARS)[number];
export const AVATAR_NAMES: Record<AvatarId, string> = {
  kite: 'Patang', marble: 'Goli', top: 'Lattu', dice: 'Pasa', chalk: 'Chalky', duster: 'Duster', tiffin: 'Tiffin', bell: 'Ghanti', ball: 'Googly', plane: 'Jet',
  pencil: 'Scribble', pawn: 'Raja', yoyo: 'Yo-yo', queen: 'Rani', shuttle: 'Birdie', stones: 'Saat', compass: 'Compass', inkpot: 'Inky', slinky: 'Slinky', catapult: 'Gulel',
};
/** The first avatars were animal emoji. Accounts made then keep working and get a matching character. */
const LEGACY: Record<string, AvatarId> = {
  fox: 'kite', owl: 'compass', cat: 'marble', dog: 'duster', panda: 'tiffin', tiger: 'ball', frog: 'top', monkey: 'bell', penguin: 'inkpot', koala: 'stones',
  lion: 'pawn', unicorn: 'plane', octopus: 'yoyo', robot: 'slinky', alien: 'dice', ghost: 'chalk',
};
/** The drawing to use for any stored avatar id. */
export const avatarKey = (id: string): string => LEGACY[id] ?? id;
export const isFreeAvatar = (id: string): boolean => (AVATARS as readonly string[]).includes(avatarKey(id));
