/**
 * The RECESS deck: one collectible card per game. The numbers on a card are its trump values,
 * 1–99, and decide rounds of Trump Cards. Every card is strong somewhere and weak somewhere.
 */
export const CARD_STATS = ['brains', 'luck', 'speed', 'noise', 'legend'] as const;
export type CardStat = (typeof CARD_STATS)[number];
export const CARD_STAT_LABELS: Record<CardStat, string> = { brains: 'Brains', luck: 'Luck', speed: 'Speed', noise: 'Noise', legend: 'Legend' };

//                                 brains luck speed noise legend
const V: Record<string, [number, number, number, number, number]> = {
  'hand-cricket': [38, 74, 71, 66, 97],
  'name-place-animal-thing': [81, 28, 78, 72, 96],
  'tic-tac-toe': [44, 12, 58, 14, 92],
  'dots-and-boxes': [84, 9, 34, 22, 86],
  sos: [70, 11, 46, 31, 79],
  'rock-paper-scissors': [16, 95, 90, 49, 93],
  'dumb-charades': [52, 24, 48, 91, 85],
  'word-chain': [76, 18, 73, 44, 68],
  'snake-and-ladder': [3, 99, 25, 47, 95],
  'memory-cards': [88, 33, 40, 13, 64],
  hangman: [72, 36, 29, 26, 82],
  'would-you-rather': [21, 42, 31, 80, 55],
  'twenty-questions': [87, 30, 19, 53, 62],
  tambola: [6, 98, 37, 84, 88],
  ludo: [47, 89, 15, 78, 99],
  'paper-football': [80, 7, 27, 17, 57],
  'chinese-whispers': [14, 63, 36, 86, 83],
  'truth-or-dare': [10, 70, 22, 94, 87],
  antakshari: [61, 20, 52, 98, 94],
  'guess-the-drawing': [66, 39, 76, 82, 60],
  carrom: [67, 26, 43, 35, 91],
  goli: [41, 45, 38, 32, 90],
  stapoo: [27, 34, 62, 40, 84],
  kabaddi: [50, 16, 93, 96, 98],
  'kho-kho': [43, 13, 97, 88, 89],
  lagori: [35, 40, 87, 92, 81],
  'connect-four': [78, 8, 50, 19, 67],
  'type-racer': [54, 5, 99, 11, 41],
  'typing-test': [48, 4, 96, 8, 36],
  'wordle-race': [92, 32, 65, 10, 45],
  'sequence-memory': [95, 6, 59, 15, 39],
  'trump-cards': [57, 81, 54, 58, 80],
};

export interface DeckCard { id: string; no: number; stats: Record<CardStat, number> }
export const DECK: DeckCard[] = Object.entries(V).map(([id, v], i) => ({ id, no: i + 1, stats: Object.fromEntries(CARD_STATS.map((s, k) => [s, v[k]!])) as Record<CardStat, number> }));
export const cardFor = (gameId: string): DeckCard | undefined => DECK.find((c) => c.id === gameId);
