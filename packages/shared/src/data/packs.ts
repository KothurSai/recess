/** Content packs for word and party games. Kept as data so packs can grow without touching game logic. */

export const HANGMAN_CATEGORIES = {
  animals: {
    label: 'Animals',
    words: ['elephant', 'giraffe', 'kangaroo', 'penguin', 'cheetah', 'dolphin', 'octopus', 'peacock', 'squirrel', 'crocodile', 'butterfly', 'rhinoceros', 'hedgehog', 'flamingo', 'leopard', 'tortoise', 'chimpanzee', 'porcupine', 'jellyfish', 'camel', 'buffalo', 'parrot', 'scorpion', 'mongoose', 'sparrow'],
  },
  countries: {
    label: 'Countries',
    words: ['india', 'brazil', 'canada', 'australia', 'germany', 'argentina', 'egypt', 'japan', 'mexico', 'nigeria', 'portugal', 'singapore', 'thailand', 'norway', 'kenya', 'indonesia', 'switzerland', 'bangladesh', 'vietnam', 'morocco', 'netherlands', 'nepal', 'iceland', 'peru', 'greece'],
  },
  food: {
    label: 'Food',
    words: ['biryani', 'samosa', 'dosa', 'pizza', 'noodles', 'chocolate', 'pancake', 'jalebi', 'sandwich', 'burger', 'icecream', 'popcorn', 'paneer', 'idli', 'momos', 'pasta', 'gulabjamun', 'khichdi', 'pakora', 'lasagna', 'cupcake', 'omelette', 'rasgulla', 'vadapav', 'sushi'],
  },
  school: {
    label: 'School',
    words: ['blackboard', 'notebook', 'sharpener', 'eraser', 'compass', 'protractor', 'headmaster', 'assembly', 'homework', 'timetable', 'uniform', 'library', 'canteen', 'playground', 'examination', 'geography', 'chemistry', 'stapler', 'backpack', 'attendance', 'recess', 'principal', 'classroom', 'dictionary', 'scholarship'],
  },
  sports: {
    label: 'Sports',
    words: ['cricket', 'football', 'badminton', 'kabaddi', 'hockey', 'basketball', 'tennis', 'volleyball', 'swimming', 'wrestling', 'archery', 'cycling', 'marathon', 'gymnastics', 'chess', 'boxing', 'carrom', 'skating', 'athletics', 'squash', 'baseball', 'rowing', 'karate', 'snooker', 'fencing'],
  },
} as const;
export type HangmanCategory = keyof typeof HANGMAN_CATEGORIES;

export const WYR_PACKS = {
  classic: {
    label: 'Classic',
    prompts: [
      ['be able to fly', 'be invisible'],
      ['never use social media again', 'never watch TV again'],
      ['always be 10 minutes late', 'always be 20 minutes early'],
      ['have more time', 'have more money'],
      ['live without music', 'live without movies'],
      ['speak every language', 'play every instrument'],
      ['explore space', 'explore the deep ocean'],
      ['have a rewind button', 'have a pause button for life'],
      ['know the future', 'change the past'],
      ['only whisper', 'only shout'],
      ['have unlimited free travel', 'never pay for food again'],
      ['be the funniest person in the room', 'be the smartest'],
    ],
  },
  school: {
    label: 'School days',
    prompts: [
      ['have homework every day', 'have exams every week'],
      ['sit on the first bench', 'sit on the last bench'],
      ['be the class monitor', 'be the sports captain'],
      ['have a 2-hour lunch break', 'finish school at noon'],
      ['repeat your favourite school year', 'skip straight to graduation'],
      ['give a speech in assembly', 'sing in the annual day function'],
      ['have the strictest teacher who is fair', 'the nicest teacher who grades randomly'],
      ['lose your homework', 'lose your tiffin box'],
      ['have PT every period', 'never have PT again'],
      ['write with a fountain pen forever', 'write with a pencil forever'],
    ],
  },
  food: {
    label: 'Food fights',
    prompts: [
      ['eat only biryani forever', 'eat only dosa forever'],
      ['give up chocolate', 'give up chips'],
      ['always eat spicy food', 'never eat spicy food'],
      ['have chai forever', 'have coffee forever'],
      ['eat street food every day', 'eat home food every day'],
      ['only eat breakfast foods', 'never eat breakfast foods again'],
      ['eat a raw onion', 'drink a glass of pickle juice'],
      ['have dessert before every meal', 'never have dessert'],
    ],
  },
  powers: {
    label: 'Superpowers',
    prompts: [
      ['read minds', 'see through walls'],
      ['teleport', 'time travel'],
      ['control the weather', 'talk to animals'],
      ['never need sleep', 'never need food'],
      ['be super strong', 'be super fast'],
      ['breathe underwater', 'survive in space'],
      ['shape-shift', 'duplicate yourself'],
      ['heal others', 'heal yourself instantly'],
    ],
  },
} as const;
export type WyrPack = keyof typeof WYR_PACKS;

export const TWENTY_Q_SECRETS: Record<'person' | 'place' | 'animal' | 'thing', string[]> = {
  person: ['a teacher', 'a pilot', 'a doctor', 'a chef', 'an astronaut', 'a cricketer', 'a magician', 'a firefighter', 'a farmer', 'a detective'],
  place: ['a library', 'a beach', 'a railway station', 'a zoo', 'a hospital', 'a cinema hall', 'a desert', 'the moon', 'a temple', 'a stadium'],
  animal: ['an elephant', 'a penguin', 'a snake', 'a cat', 'a shark', 'a parrot', 'a camel', 'a frog', 'an owl', 'a tiger'],
  thing: ['an umbrella', 'a pencil', 'a bicycle', 'a mirror', 'a laptop', 'a pressure cooker', 'a kite', 'a football', 'a clock', 'a toothbrush'],
};

export const TRUTH_OR_DARE_PACKS = {
  mild: {
    label: 'Mild (friends)',
    truths: [
      'What was your most embarrassing moment in school?',
      'Who was your favourite teacher and why?',
      'What is the silliest thing you have ever cried about?',
      'What is a habit you are secretly proud of?',
      'What is the last lie you told?',
      'Which app do you spend the most time on?',
      'What is your guilty-pleasure song?',
      'What is the weirdest food combination you enjoy?',
      'Have you ever pretended to be sick to skip something?',
      'What is one thing you would change about yourself?',
      'What is your most irrational fear?',
      'What is the best compliment you have ever received?',
    ],
    dares: [
      'Talk in a robot voice until your next turn.',
      'Do your best impression of a teacher everyone knows.',
      'Send a 👋 to the third person in your recent chats.',
      'Do 10 jumping jacks on camera.',
      'Sing the chorus of any song in a funny accent.',
      'Speak only in questions until your next turn.',
      'Share the last photo in your gallery (if you’re comfortable).',
      'Do a dramatic movie-trailer voice describing your day.',
      'Balance a spoon on your nose for 10 seconds.',
      'Write a two-line poem about the player to your left.',
      'Make up a new handshake and teach it to someone.',
      'Act like a cricket commentator for the next minute.',
    ],
  },
  spicy: {
    label: 'Bold (close friends)',
    truths: [
      'Who in this room would you trust with your phone unlocked?',
      'What is the most childish thing you still do?',
      'What is a secret talent nobody here knows about?',
      'What is something you have never told your parents?',
      'Which friend do you text the most?',
      'What is the most rebellious thing you have done?',
      'What is the worst gift you have ever received?',
      'What is something you pretend to like but actually hate?',
    ],
    dares: [
      'Let the group pick your profile picture for one hour.',
      'Call a friend and sing “Happy Birthday” even if it isn’t their birthday.',
      'Read your last sent message aloud.',
      'Let someone in the room post a status for you (keep it kind).',
      'Speak in rhymes until your next turn.',
      'Do your best dance move for 15 seconds.',
      'Tell the group a joke. If nobody laughs, do another dare.',
      'Imitate another player until someone guesses who.',
    ],
  },
} as const;
export type TruthOrDarePack = keyof typeof TRUTH_OR_DARE_PACKS;

export const DRAWING_WORDS = {
  easy: ['sun', 'house', 'tree', 'cat', 'fish', 'car', 'ball', 'star', 'cup', 'apple', 'kite', 'boat', 'moon', 'flower', 'book', 'chair', 'hat', 'clock', 'bird', 'umbrella', 'egg', 'shoe', 'key', 'door', 'bed', 'pen', 'leaf', 'cloud', 'bus', 'train', 'bell', 'drum', 'duck', 'frog', 'ant', 'heart', 'banana', 'mango', 'candle', 'bottle', 'spoon', 'glasses', 'ring', 'sock', 'tent', 'snail', 'pencil', 'ladder', 'balloon', 'crown', 'carrot', 'phone', 'lamp', 'window', 'bread', 'cake', 'dog', 'cow', 'goat', 'spider'],
  medium: ['bicycle', 'rainbow', 'snowman', 'rocket', 'guitar', 'butterfly', 'castle', 'elephant', 'pizza', 'robot', 'ladder', 'lighthouse', 'scissors', 'mountain', 'camera', 'dinosaur', 'cricket bat', 'auto rickshaw', 'ice cream', 'telescope', 'helicopter', 'penguin', 'octopus', 'giraffe', 'kangaroo', 'pineapple', 'sandwich', 'mermaid', 'pirate', 'tractor', 'skateboard', 'headphones', 'backpack', 'toothbrush', 'peacock', 'samosa', 'temple', 'windmill', 'cactus', 'anchor', 'treehouse', 'carrom board', 'paper boat', 'school bag', 'sunflower', 'igloo', 'compass', 'microphone', 'hammock', 'fire engine', 'scarecrow', 'trophy', 'popcorn', 'chess', 'tortoise', 'jellyfish', 'submarine', 'campfire', 'calculator', 'hot air balloon'],
  hard: ['traffic jam', 'homework', 'birthday party', 'thunderstorm', 'treasure map', 'roller coaster', 'school bus', 'firework', 'haunted house', 'time machine', 'parachute', 'volcano', 'tug of war', 'hopscotch', 'jigsaw puzzle', 'magnifying glass', 'tightrope', 'spaceship', 'waterfall', 'fortune teller', 'monsoon', 'sleepover', 'stage fright', 'lunch break', 'sunburn', 'power cut', 'exam result', 'traffic police', 'wedding', 'cricket match', 'hide and seek', 'shooting star', 'black hole', 'lost and found', 'night shift', 'snakes and ladders', 'news reader', 'deep sea diver', 'mirror maze', 'class monitor', 'pillow fight', 'loud alarm', 'fashion show', 'echo', 'gravity', 'hiccup', 'daydream', 'nightmare', 'invisible man', 'rush hour', 'standing ovation', 'jet lag', 'brain freeze', 'photobomb', 'sandcastle', 'bungee jump', 'magic trick', 'last bench', 'kite festival', 'water balloon'],
} as const;

export const WHISPER_STARTERS = [
  'The purple elephant borrowed my pencil and never gave it back',
  'Our principal secretly practises cartwheels behind the library',
  'Seven crows were arguing about who ate the last samosa',
  'The canteen uncle says Thursday’s jalebis are made with moonlight',
  'My grandmother won a dance competition riding a scooter',
  'A confused penguin joined the school assembly this morning',
  'Whoever finds the golden eraser gets a free holiday',
  'The physics teacher’s cat can solve simple equations',
  'Bring an umbrella, the clouds are planning a surprise party',
  'The new boy in class can whistle the national anthem backwards',
];

export const MEMORY_SYMBOLS = ['🍎', '🚀', '🐯', '🎈', '⚽', '🌈', '🎸', '🍕', '🦋', '🌵', '🍩', '🐙', '🎩', '🪁', '🍉', '🦄', '🚲', '🧩', '🎯', '🐢', '🍦', '⭐', '🏏', '🔔'];
