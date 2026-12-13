/** Prompt bank for Dumb Charades. Kept as data so new packs can be added without touching game logic. */
export const CHARADES_PACKS = {
  bollywood: {
    label: 'Bollywood movies',
    prompts: [
      'Sholay', 'Dilwale Dulhania Le Jayenge', 'Lagaan', '3 Idiots', 'Kuch Kuch Hota Hai', 'Taare Zameen Par', 'Dangal', 'Zindagi Na Milegi Dobara',
      'Chak De India', 'Munna Bhai MBBS', 'Andaz Apna Apna', 'Hera Pheri', 'Jab We Met', 'Rang De Basanti', 'Queen', 'Barfi', 'PK', 'Gully Boy',
      'Swades', 'Kabhi Khushi Kabhie Gham', 'Om Shanti Om', 'Dil Chahta Hai', 'Mughal-e-Azam', 'Mother India', 'Golmaal', 'Bajrangi Bhaijaan',
      'Kal Ho Naa Ho', 'Devdas', 'Jodhaa Akbar', 'Yeh Jawaani Hai Deewani', 'Krrish', 'Dhoom', 'Lage Raho Munna Bhai', 'Padosan', 'Chupke Chupke',
    ],
  },
  hollywood: {
    label: 'Hollywood movies',
    prompts: [
      'Titanic', 'The Lion King', 'Jurassic Park', 'Home Alone', 'Finding Nemo', 'Toy Story', 'The Matrix', 'Jaws', 'Frozen', 'Up',
      'The Dark Knight', 'Back to the Future', 'Forrest Gump', 'Inception', 'Avatar', 'Shrek', 'Spider-Man', 'The Incredibles', 'Ratatouille',
      'Star Wars', 'Harry Potter', 'Pirates of the Caribbean', 'Kung Fu Panda', 'Ghostbusters', 'Jumanji', 'The Jungle Book', 'Cars', 'Inside Out',
      'Mission Impossible', 'The Godfather', 'Rocky', 'E.T.', 'Mean Girls', 'Night at the Museum', 'Despicable Me',
    ],
  },
  animals: {
    label: 'Animals',
    prompts: [
      'Elephant', 'Kangaroo', 'Penguin', 'Giraffe', 'Monkey', 'Snake', 'Crab', 'Octopus', 'Peacock', 'Frog', 'Rabbit', 'Chicken', 'Gorilla',
      'Camel', 'Owl', 'Shark', 'Butterfly', 'Crocodile', 'Horse', 'Squirrel', 'Bat', 'Tortoise', 'Lion', 'Duck', 'Spider', 'Cow', 'Dolphin', 'Bee',
    ],
  },
  actions: {
    label: 'Everyday actions',
    prompts: [
      'Brushing teeth', 'Riding a bicycle', 'Flying a kite', 'Taking a selfie', 'Sneezing', 'Swimming', 'Playing cricket', 'Doing homework',
      'Cooking pasta', 'Climbing a tree', 'Waiting for the school bus', 'Skipping rope', 'Washing dishes', 'Blowing up a balloon', 'Ironing clothes',
      'Reading a newspaper', 'Changing a light bulb', 'Walking a dog', 'Getting a haircut', 'Painting a wall', 'Writing an exam', 'Dancing at a wedding',
      'Eating a hot samosa', 'Catching a bus', 'Opening a stuck jar',
    ],
  },
  objects: {
    label: 'Things',
    prompts: [
      'Umbrella', 'Toothbrush', 'Ceiling fan', 'Pressure cooker', 'Scissors', 'Ladder', 'Bicycle', 'Guitar', 'Camera', 'Telescope', 'Lipstick',
      'Remote control', 'Pencil sharpener', 'Water bottle', 'Backpack', 'Alarm clock', 'Rubber band', 'Compass box', 'Hairdryer', 'Football',
      'Sunglasses', 'Candle', 'Kite', 'Mirror', 'Rocking chair',
    ],
  },
} as const;

export type CharadesPack = keyof typeof CHARADES_PACKS;
export const CHARADES_PACK_IDS = Object.keys(CHARADES_PACKS) as CharadesPack[];

/**
 * Clue vocabulary for online acting. The actor may only send tokens from this list —
 * no letters or words — which keeps the spirit of "dumb" charades when you can't see each other.
 */
export const CHARADES_GESTURES = [
  'movie', 'song', 'book', 'show', 'words-1', 'words-2', 'words-3', 'words-4', 'words-5', 'word-next', 'syllables', 'sounds-like',
  'small-word', 'whole-thing', 'longer', 'shorter', 'yes', 'no', 'close', 'opposite', 'person', 'place', 'animal', 'action',
] as const;

export const CHARADES_EMOJI = [
  '😀', '😢', '😡', '😱', '😍', '🤔', '😴', '🤣', '🤫', '🥶', '🥵', '🤢', '👶', '👴', '👮', '🧙', '🦸', '👻', '🤖', '👽',
  '❤️', '💔', '🔥', '💧', '⚡', '🌙', '☀️', '⭐', '🌈', '❄️', '🌊', '⛰️', '🏝️', '🏙️', '🏫', '🏠', '🚗', '🚂', '✈️', '🚀',
  '🚢', '🚲', '⚽', '🏏', '🏆', '🎵', '🎸', '🥁', '🎬', '📷', '📚', '✏️', '💰', '💍', '👑', '🔫', '🗡️', '💣', '🍕', '🍔',
  '🍦', '🍎', '🍌', '🦁', '🐯', '🐘', '🐒', '🐍', '🐟', '🦈', '🐧', '🐔', '🐶', '🐱', '🦋', '🌳', '🌹', '🕰️', '💡', '🔑',
  '➕', '➖', '❓', '❗', '⬆️', '⬇️', '⬅️', '➡️', '🔁', '🔢',
] as const;

export const CHARADES_TOKENS: ReadonlySet<string> = new Set<string>([...CHARADES_GESTURES, ...CHARADES_EMOJI]);
