import { CHARADES_PACKS, HANGMAN_CATEGORIES, TRUTH_OR_DARE_PACKS, WYR_PACKS } from '@recess/shared';

/** What the lobby lets a host change, per game. */
export type Field =
  | { key: string; label: string; kind: 'choice'; options: { value: string | number; label: string }[] }
  | { key: string; label: string; kind: 'toggle'; hint?: string }
  | { key: string; label: string; kind: 'categories' }
  | { key: string; label: string; kind: 'lines'; hint?: string; max: number; pairs?: boolean };

const n = (...vals: number[]) => vals.map((v) => ({ value: v, label: String(v) }));
const opts = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));
const packs = (p: Record<string, { label: string }>) => Object.entries(p).map(([value, v]) => ({ value, label: v.label }));
const secs = (...vals: number[]) => vals.map((v) => ({ value: v, label: v === 0 ? 'Off' : `${v}s` }));

export const SETTINGS: Record<string, Field[]> = {
  'hand-cricket': [
    { key: 'overs', label: 'Overs per innings', kind: 'choice', options: [...n(1, 2, 3, 5), { value: 0, label: 'Unlimited' }] },
    { key: 'wicketsPerPlayer', label: 'Wickets per batter', kind: 'choice', options: n(1, 2, 3) },
    { key: 'pickSeconds', label: 'Time per throw', kind: 'choice', options: secs(5, 10, 15) },
  ],
  'name-place-animal-thing': [
    { key: 'rounds', label: 'Rounds', kind: 'choice', options: n(1, 3, 5, 7) },
    { key: 'roundSeconds', label: 'Time to write', kind: 'choice', options: secs(45, 60, 90, 120) },
    { key: 'stopEnabled', label: 'Allow STOP!', kind: 'toggle', hint: 'First full sheet gives everyone else 10 seconds' },
    { key: 'includeHardLetters', label: 'Include Q, V, X, Y, Z', kind: 'toggle' },
    { key: 'categories', label: 'Categories', kind: 'categories' },
  ],
  'tic-tac-toe': [
    { key: 'size', label: 'Board size', kind: 'choice', options: [3, 4, 5, 6, 7].map((v) => ({ value: v, label: `${v}×${v}` })) },
    { key: 'winLength', label: 'In a row to win', kind: 'choice', options: n(3, 4, 5) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  'dots-and-boxes': [
    { key: 'rows', label: 'Rows', kind: 'choice', options: n(3, 4, 5, 6, 8) },
    { key: 'cols', label: 'Columns', kind: 'choice', options: n(3, 4, 5, 6, 8) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  sos: [
    { key: 'size', label: 'Board size', kind: 'choice', options: [4, 5, 6, 8, 10].map((v) => ({ value: v, label: `${v}×${v}` })) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  'rock-paper-scissors': [
    { key: 'bestOf', label: 'Match length', kind: 'choice', options: [3, 5, 7].map((v) => ({ value: v, label: `Best of ${v}` })) },
    { key: 'pickSeconds', label: 'Time per throw', kind: 'choice', options: secs(5, 10, 20) },
  ],
  'dumb-charades': [
    { key: 'pack', label: 'Prompts', kind: 'choice', options: [{ value: 'mixed', label: 'Mixed' }, ...Object.entries(CHARADES_PACKS).map(([k, v]) => ({ value: k, label: v.label }))] },
    { key: 'mode', label: 'Mode', kind: 'choice', options: [{ value: 'auto', label: 'Auto' }, { value: 'teams', label: 'Teams (4+)' }, { value: 'solo', label: 'Everyone guesses' }] },
    { key: 'turnSeconds', label: 'Acting time', kind: 'choice', options: secs(45, 75, 120) },
    { key: 'turnsPerPlayer', label: 'Turns each', kind: 'choice', options: n(1, 2, 3) },
    { key: 'skipsPerTurn', label: 'Skips per turn', kind: 'choice', options: n(0, 1, 2, 3) },
  ],
  'word-chain': [
    { key: 'difficulty', label: 'Difficulty', kind: 'choice', options: [{ value: 'easy', label: 'Easy (3+ letters)' }, { value: 'medium', label: 'Medium (4+)' }, { value: 'hard', label: 'Hard (5+)' }] },
    { key: 'lives', label: 'Lives', kind: 'choice', options: n(1, 2, 3) },
  ],
  'snake-and-ladder': [
    { key: 'board', label: 'Board', kind: 'choice', options: opts({ classic: 'Classic', random: 'Random snakes & ladders' }) },
    { key: 'exactFinish', label: 'Exact roll to finish', kind: 'toggle', hint: 'Overshoot 100 and you bounce back' },
    { key: 'sixRollsAgain', label: 'Six rolls again', kind: 'toggle' },
    { key: 'turnSeconds', label: 'Roll timer', kind: 'choice', options: secs(0, 10, 15, 30) },
  ],
  'memory-cards': [
    { key: 'pairs', label: 'Pairs', kind: 'choice', options: [8, 12, 18].map((v) => ({ value: v, label: `${v} pairs` })) },
    { key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(0, 10, 20, 30) },
  ],
  hangman: [
    { key: 'mode', label: 'Who picks the word', kind: 'choice', options: opts({ setter: 'Players take turns', server: 'Random words' }) },
    { key: 'category', label: 'Category', kind: 'choice', options: [{ value: 'mixed', label: 'Mixed' }, ...packs(HANGMAN_CATEGORIES)] },
    { key: 'difficulty', label: 'Lives', kind: 'choice', options: opts({ easy: 'Easy (8)', medium: 'Medium (6)', hard: 'Hard (5)' }) },
    { key: 'rounds', label: 'Rounds (random words)', kind: 'choice', options: n(1, 3, 5) },
    { key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(0, 15, 20, 30) },
  ],
  'would-you-rather': [
    { key: 'pack', label: 'Questions', kind: 'choice', options: [{ value: 'mixed', label: 'Mixed' }, ...packs(WYR_PACKS), { value: 'custom', label: 'Only mine' }] },
    { key: 'rounds', label: 'Rounds', kind: 'choice', options: n(3, 6, 10, 15) },
    { key: 'voteSeconds', label: 'Vote timer', kind: 'choice', options: secs(15, 25, 45) },
    { key: 'custom', label: 'Your own questions', kind: 'lines', pairs: true, max: 20, hint: 'One per line: option A | option B' },
  ],
  'twenty-questions': [
    { key: 'questions', label: 'Questions allowed', kind: 'choice', options: n(10, 20, 30) },
    { key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(30, 45, 60, 90) },
  ],
  tambola: [
    { key: 'callSeconds', label: 'Time between numbers', kind: 'choice', options: secs(3, 5, 8, 12) },
    { key: 'ticketsPerPlayer', label: 'Tickets each', kind: 'choice', options: n(1, 2, 3) },
  ],
  ludo: [{ key: 'turnSeconds', label: 'Turn timer', kind: 'choice', options: secs(0, 15, 20, 30) }],
  'paper-football': [
    { key: 'width', label: 'Pitch width', kind: 'choice', options: n(6, 8, 10) },
    { key: 'height', label: 'Pitch length', kind: 'choice', options: n(8, 10, 12) },
    { key: 'goalsToWin', label: 'Goals to win', kind: 'choice', options: n(1, 2, 3) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 15, 30, 60) },
  ],
  'chinese-whispers': [
    { key: 'peekSeconds', label: 'Time to memorise', kind: 'choice', options: secs(4, 6, 10) },
    { key: 'writeSeconds', label: 'Time to write', kind: 'choice', options: secs(20, 40, 60) },
    { key: 'voteSeconds', label: 'Time to vote', kind: 'choice', options: secs(20, 40, 60) },
  ],
  'truth-or-dare': [
    { key: 'pack', label: 'Prompts', kind: 'choice', options: packs(TRUTH_OR_DARE_PACKS) },
    { key: 'turnsEach', label: 'Turns each', kind: 'choice', options: n(1, 2, 3, 5) },
    { key: 'skipsEach', label: 'Skips each', kind: 'choice', options: n(0, 1, 2, 3) },
    { key: 'performSeconds', label: 'Time to answer / perform', kind: 'choice', options: secs(60, 90, 120) },
    { key: 'friendsAsk', label: 'Players make up the questions', kind: 'toggle' },
    { key: 'customTruths', label: 'Your own truths', kind: 'lines', max: 30, hint: 'One per line' },
    { key: 'customDares', label: 'Your own dares', kind: 'lines', max: 30, hint: 'One per line' },
  ],
  antakshari: [
    { key: 'turnsPerTeam', label: 'Songs per team', kind: 'choice', options: n(3, 6, 10, 15) },
    { key: 'turnSeconds', label: 'Time to sing', kind: 'choice', options: secs(20, 40, 60) },
  ],
  'guess-the-drawing': [
    { key: 'rounds', label: 'Rounds', kind: 'choice', options: n(1, 2, 3, 4, 5) },
    { key: 'drawSeconds', label: 'Drawing time', kind: 'choice', options: secs(45, 80, 120, 180) },
    { key: 'difficulty', label: 'Words', kind: 'choice', options: opts({ easy: 'Easy', medium: 'Medium', hard: 'Hard', mixed: 'Mixed' }) },
    { key: 'wordChoices', label: 'Word choices', kind: 'choice', options: n(1, 2, 3, 4, 5) },
    { key: 'hints', label: 'Letter hints', kind: 'choice', options: [{ value: 0, label: 'None' }, ...n(1, 2, 3, 4)] },
    { key: 'customWords', label: 'Your own words', kind: 'lines', max: 300, hint: 'One per line (2–30 letters)' },
    { key: 'customOnly', label: 'Only use my words', kind: 'toggle', hint: 'Needs at least 5 custom words' },
  ],
  'connect-four': [
    { key: 'size', label: 'Board', kind: 'choice', options: opts({ classic: '7 × 6', large: '8 × 7', huge: '9 × 7' }) },
    { key: 'turnSeconds', label: 'Move timer', kind: 'choice', options: secs(0, 10, 20, 30) },
  ],
  'type-racer': [
    { key: 'maxSeconds', label: 'Time limit', kind: 'choice', options: secs(60, 150, 300) },
  ],
  'typing-test': [
    { key: 'seconds', label: 'Test length', kind: 'choice', options: secs(15, 30, 60, 120) },
  ],
  'wordle-race': [
    { key: 'rounds', label: 'Words', kind: 'choice', options: n(1, 3, 5, 7) },
    { key: 'roundSeconds', label: 'Time per word', kind: 'choice', options: secs(90, 150, 240) },
  ],
  'sequence-memory': [
    { key: 'grid', label: 'Grid', kind: 'choice', options: [{ value: 3, label: '3 × 3' }, { value: 4, label: '4 × 4' }] },
    { key: 'lives', label: 'Lives', kind: 'choice', options: n(1, 2, 3) },
    { key: 'speed', label: 'Speed', kind: 'choice', options: opts({ relaxed: 'Relaxed', normal: 'Normal', fast: 'Fast' }) },
  ],
  'trump-cards': [
    { key: 'cards', label: 'Cards each', kind: 'choice', options: n(5, 8, 10) },
    { key: 'rounds', label: 'Rounds', kind: 'choice', options: n(10, 20, 40) },
    { key: 'turnSeconds', label: 'Time to call', kind: 'choice', options: secs(10, 20, 30) },
  ],
  carrom: [{ key: 'turnSeconds', label: 'Shot timer', kind: 'choice', options: secs(15, 30, 45) }],
  goli: [
    { key: 'marbles', label: 'Marbles in the ring', kind: 'choice', options: n(9, 13, 17) },
    { key: 'shotsEach', label: 'Shots each', kind: 'choice', options: n(8, 12, 20) },
    { key: 'turnSeconds', label: 'Shot timer', kind: 'choice', options: secs(15, 25, 40) },
  ],
  stapoo: [
    { key: 'turnsEach', label: 'Turns each', kind: 'choice', options: n(8, 14, 20) },
    { key: 'hopSeconds', label: 'Time per hop', kind: 'choice', options: secs(2, 4, 6) },
    { key: 'wobble', label: 'Throw wobble', kind: 'choice', options: opts({ low: 'Steady hands', normal: 'Normal', high: 'Windy day' }) },
  ],
  kabaddi: [
    { key: 'raidsEach', label: 'Raids per team', kind: 'choice', options: n(2, 3, 5, 8) },
    { key: 'breathSeconds', label: 'Breath (raid time)', kind: 'choice', options: secs(15, 20, 30) },
  ],
  'kho-kho': [
    { key: 'inningsSeconds', label: 'Innings length', kind: 'choice', options: secs(45, 60, 90, 120) },
    { key: 'inningsEach', label: 'Innings per team', kind: 'choice', options: n(1, 2) },
  ],
  lagori: [
    { key: 'roundsEach', label: 'Rounds per team', kind: 'choice', options: n(1, 2, 3) },
    { key: 'rebuildSeconds', label: 'Time to rebuild', kind: 'choice', options: secs(45, 60, 90) },
  ],
};
