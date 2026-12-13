import type { AnyGameModule, GameCategory, GameMeta } from './engine.js';
import { handCricket } from './games/handcricket.js';
import { namePlaceAnimalThing } from './games/npat.js';
import { ticTacToe } from './games/tictactoe.js';
import { dotsAndBoxes } from './games/dotsandboxes.js';
import { sos } from './games/sos.js';
import { rockPaperScissors } from './games/rps.js';
import { dumbCharades } from './games/charades.js';
import { wordChain } from './games/wordchain.js';

/** Playable games, in MVP priority order. Adding a game = adding a module here + a UI board. */
export const GAME_MODULES: Record<string, AnyGameModule> = Object.fromEntries(
  [handCricket, namePlaceAnimalThing, ticTacToe, dotsAndBoxes, sos, rockPaperScissors, dumbCharades, wordChain].map((m) => [m.meta.id, m]),
);

export const getGame = (id: string): AnyGameModule | undefined => GAME_MODULES[id];

export interface RoadmapGame {
  id: string;
  name: string;
  category: GameCategory;
  tagline: string;
  /** Engine that will host it once built. */
  engine: 'board' | 'phaser';
}

/** Games on the roadmap. Shown in the library as "Coming soon" — never playable until implemented. */
export const ROADMAP_GAMES: RoadmapGame[] = [
  { id: 'paper-football', name: 'Paper Football', category: 'paper', engine: 'board', tagline: 'Flick-free grid football from the back bench.' },
  { id: 'hangman', name: 'Hangman', category: 'word', engine: 'board', tagline: 'Guess the word before the drawing is finished.' },
  { id: 'antakshari', name: 'Antakshari', category: 'party', engine: 'board', tagline: 'Sing from the last letter. Team vs team.' },
  { id: 'truth-or-dare', name: 'Truth or Dare', category: 'party', engine: 'board', tagline: 'Moderated prompts for private rooms.' },
  { id: 'chinese-whispers', name: 'Chinese Whispers', category: 'party', engine: 'board', tagline: 'Pass it on — and watch the message mutate.' },
  { id: 'lagori', name: 'Lagori', category: 'playground', engine: 'phaser', tagline: 'Knock the seven stones, rebuild before you are tagged.' },
  { id: 'kho-kho', name: 'Kho Kho', category: 'playground', engine: 'phaser', tagline: 'Chase, tap, “Kho!”' },
  { id: 'kabaddi', name: 'Kabaddi', category: 'playground', engine: 'phaser', tagline: 'One breath. Raid. Return.' },
  { id: 'goli', name: 'Goli', category: 'playground', engine: 'phaser', tagline: 'Marbles, aim and bragging rights.' },
  { id: 'stapoo', name: 'Stapoo', category: 'playground', engine: 'phaser', tagline: 'Hopscotch with a stone and steady feet.' },
  { id: 'ludo', name: 'Ludo', category: 'board', engine: 'board', tagline: 'Roll a six to get out. Cut everyone.' },
  { id: 'snake-and-ladder', name: 'Snake and Ladder', category: 'board', engine: 'board', tagline: 'So close to 100. Then the snake.' },
  { id: 'carrom', name: 'Carrom', category: 'board', engine: 'phaser', tagline: 'Pocket the queen — and cover it.' },
  { id: 'tambola', name: 'Tambola', category: 'board', engine: 'board', tagline: 'Early five, full house, jaldi five!' },
  { id: 'memory-cards', name: 'Memory Cards', category: 'board', engine: 'board', tagline: 'Flip two. Remember everything.' },
  { id: 'guess-the-drawing', name: 'Guess the Drawing', category: 'party', engine: 'board', tagline: 'Draw on the board, everyone guesses.' },
  { id: 'twenty-questions', name: '20 Questions', category: 'party', engine: 'board', tagline: 'Yes or no only. Twenty tries.' },
  { id: 'would-you-rather', name: 'Would You Rather', category: 'party', engine: 'board', tagline: 'Impossible choices, instant debates.' },
];

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  paper: 'Paper & Pen',
  word: 'Word Games',
  playground: 'Playground',
  party: 'Party',
  board: 'Board',
};

export const listGameMeta = (): GameMeta[] => Object.values(GAME_MODULES).map((m) => m.meta);
