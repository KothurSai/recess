import type { BotBrain } from './types.js';
import { connectFourBot, dotsBot, trumpBot, ludoBot, memoryBot, paperFootballBot, snakeLadderBot, sosBot, tambolaBot, ticTacToeBot } from './board.js';
import { carromBot, goliBot, kabaddiBot, khoKhoBot, lagoriBot, stapooBot } from './arena.js';
import { hangmanBot, npatBot, sequenceBot, typeRacerBot, typingTestBot, wordChainBot, wordleBot } from './words.js';
import { antakshariBot, charadesBot, drawingBot, handCricketBot, rpsBot, truthOrDareBot, twentyQBot, whispersBot, wyrBot } from './party.js';

/** One brain per game. A test makes sure every game in the registry has one. */
export const BOT_BRAINS: Record<string, BotBrain> = {
  'hand-cricket': handCricketBot,
  'name-place-animal-thing': npatBot,
  'tic-tac-toe': ticTacToeBot,
  'dots-and-boxes': dotsBot,
  sos: sosBot,
  'rock-paper-scissors': rpsBot,
  'dumb-charades': charadesBot,
  'word-chain': wordChainBot,
  'snake-and-ladder': snakeLadderBot,
  'memory-cards': memoryBot,
  hangman: hangmanBot,
  'would-you-rather': wyrBot,
  'twenty-questions': twentyQBot,
  tambola: tambolaBot,
  ludo: ludoBot,
  'paper-football': paperFootballBot,
  'chinese-whispers': whispersBot,
  'truth-or-dare': truthOrDareBot,
  antakshari: antakshariBot,
  'guess-the-drawing': drawingBot,
  carrom: carromBot,
  goli: goliBot,
  stapoo: stapooBot,
  kabaddi: kabaddiBot,
  'kho-kho': khoKhoBot,
  lagori: lagoriBot,
  'connect-four': connectFourBot,
  'type-racer': typeRacerBot,
  'typing-test': typingTestBot,
  'wordle-race': wordleBot,
  'sequence-memory': sequenceBot,
  'trump-cards': trumpBot,
};

/** How many players a bot game should have in total, where two wouldn't be much fun. */
const TABLE_SIZE: Record<string, number> = { 'would-you-rather': 4, tambola: 4, 'chinese-whispers': 4, 'guess-the-drawing': 3, 'wordle-race': 2, 'snake-and-ladder': 2, 'typing-test': 2, 'sequence-memory': 2, 'trump-cards': 3 };
export const botTableSize = (gameId: string, min: number) => Math.max(TABLE_SIZE[gameId] ?? 2, min);

/** The regulars. Names are reserved, so no player can pass as one (or be mistaken for one). */
export interface BotPersona { name: string; avatar: string; hello: string[]; win: string[]; lose: string[]; draw: string[] }
export const BOT_PERSONAS: readonly BotPersona[] = [
  { name: 'Chalky', avatar: 'chalk', hello: ['Dusting off the board. Ready?', 'Fresh chalk. Let’s go.'], win: ['Chalk one up for me.', 'That’s going on the board.'], lose: ['Wiped clean. Again?', 'You drew that up nicely.'], draw: ['Neither of us gets the star.'] },
  { name: 'Duster', avatar: 'duster', hello: ['Let’s make this quick, bell’s about to ring.', 'Back bench represent.'], win: ['Swept!', 'Clean finish.'], lose: ['Left me in the dust.', 'Okay, that was good.'], draw: ['Dust settles. Nobody wins.'] },
  { name: 'Tiffin', avatar: 'tiffin', hello: ['I traded half a sandwich to be here.', 'Playing on a full stomach. Beware.'], win: ['Delicious.', 'I’ll save you a bite.'], lose: ['You ate that up.', 'Lost my appetite. Rematch?'], draw: ['We’ll split it.'] },
  { name: 'Compass', avatar: 'compass', hello: ['Calculating… just kidding. Mostly.', 'All the angles are covered.'], win: ['Right on point.', 'Went full circle.'], lose: ['Lost my bearings there.', 'Sharp play.'], draw: ['A perfect balance.'] },
  { name: 'Marbles', avatar: 'marble', hello: ['Hope I don’t lose myself.', 'Rolling in!'], win: ['Still got all of me!', 'Knocked it out of the ring.'], lose: ['Well, I’ve lost me.', 'You’re on a roll.'], draw: ['Click. Dead even.'] },
  { name: 'Bell Boy', avatar: 'bell', hello: ['Ding ding! Game on.', 'I ring it, you bring it.'], win: ['Saved by… me.', 'Ding! Class dismissed.'], lose: ['You rang my bell.', 'Alarm bells. Again!'], draw: ['Ding… dong. Even.'] },
  { name: 'Inky', avatar: 'inkpot', hello: ['This one’s in permanent ink.', 'No erasing!'], win: ['Signed and sealed.', 'That’s in ink now.'], lose: ['Smudged it.', 'Blot on my copybook.'], draw: ['Ran out of ink together.'] },
  { name: 'Slinky', avatar: 'slinky', hello: ['Springing into action.', 'Bouncing back from last time.'], win: ['Boing!', 'All the way down the stairs.'], lose: ['Tied myself in knots.', 'I’ll bounce back.'], draw: ['We both wobbled.'] },
];

export * from './types.js';
export * from './driver.js';
export { looksFake } from './words.js';
export { answerQuestion } from './party.js';
