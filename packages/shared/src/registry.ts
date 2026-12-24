import type { AnyGameModule, GameCategory, GameMeta } from './engine.js';
import { handCricket } from './games/handcricket.js';
import { namePlaceAnimalThing } from './games/npat.js';
import { ticTacToe } from './games/tictactoe.js';
import { dotsAndBoxes } from './games/dotsandboxes.js';
import { sos } from './games/sos.js';
import { rockPaperScissors } from './games/rps.js';
import { dumbCharades } from './games/charades.js';
import { wordChain } from './games/wordchain.js';
import { snakeAndLadder } from './games/snakeladder.js';
import { memoryCards } from './games/memory.js';
import { hangman } from './games/hangman.js';
import { wouldYouRather } from './games/wouldyourather.js';
import { twentyQuestions } from './games/twentyquestions.js';
import { tambola } from './games/tambola.js';
import { ludo } from './games/ludo.js';
import { paperFootball } from './games/paperfootball.js';
import { chineseWhispers } from './games/whispers.js';
import { truthOrDare } from './games/truthordare.js';
import { antakshari } from './games/antakshari.js';
import { guessTheDrawing } from './games/drawing.js';
import { carrom } from './games/carrom.js';
import { goli } from './games/goli.js';
import { stapoo } from './games/stapoo.js';
import { kabaddi } from './games/kabaddi.js';
import { khoKho } from './games/khokho.js';
import { lagori } from './games/lagori.js';
import { connectFour } from './games/connectfour.js';
import { typeRacer } from './games/typeracer.js';
import { typingTest } from './games/typingtest.js';
import { wordleRace } from './games/wordlerace.js';
import { sequenceMemory } from './games/sequencememory.js';
import { trumpCards } from './games/trumpcards.js';

/** Playable games, in MVP priority order. Adding a game = adding a module here + a UI board. */
export const GAME_MODULES: Record<string, AnyGameModule> = Object.fromEntries(
  [
    handCricket, namePlaceAnimalThing, ticTacToe, dotsAndBoxes, sos, rockPaperScissors, dumbCharades, wordChain,
    snakeAndLadder, memoryCards, hangman, wouldYouRather, twentyQuestions, tambola,
    ludo, paperFootball, chineseWhispers, truthOrDare, antakshari, guessTheDrawing,
    carrom, goli, stapoo, kabaddi, khoKho, lagori, connectFour, typeRacer, typingTest, wordleRace, sequenceMemory, trumpCards,
  ].map((m) => [m.meta.id, m]),
);

export const getGame = (id: string): AnyGameModule | undefined => GAME_MODULES[id];

/**
 * Games with no replay: real-time ones and typing races change many times a second, drawings are
 * large, and answers in Truth or Dare and Would You Rather are nobody else's business.
 */
const NO_REPLAY = new Set(['guess-the-drawing', 'type-racer', 'typing-test', 'truth-or-dare', 'would-you-rather']);
export const hasReplay = (gameId: string) => !!getGame(gameId) && !NO_REPLAY.has(gameId) && !getGame(gameId)!.meta.realtime;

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
];

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  paper: 'Paper & Pen',
  word: 'Word Games',
  playground: 'Playground',
  party: 'Party',
  board: 'Board',
};

export const listGameMeta = (): GameMeta[] => Object.values(GAME_MODULES).map((m) => m.meta);
