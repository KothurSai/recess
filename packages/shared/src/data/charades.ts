/** Prompt bank for Dumb Charades. Kept as data so new packs can be added without touching game logic. */
export const CHARADES_PACKS = {
  bollywood: {
    label: 'Bollywood movies',
    prompts: [
      'Sholay', 'Dilwale Dulhania Le Jayenge', 'Lagaan', '3 Idiots', 'Kuch Kuch Hota Hai', 'Taare Zameen Par', 'Dangal', 'Zindagi Na Milegi Dobara',
      'Chak De India', 'Munna Bhai MBBS', 'Andaz Apna Apna', 'Hera Pheri', 'Jab We Met', 'Rang De Basanti', 'Queen', 'Barfi', 'PK', 'Gully Boy',
      'Swades', 'Kabhi Khushi Kabhie Gham', 'Om Shanti Om', 'Dil Chahta Hai', 'Mughal-e-Azam', 'Mother India', 'Golmaal', 'Bajrangi Bhaijaan',
      'Kal Ho Naa Ho', 'Devdas', 'Jodhaa Akbar', 'Yeh Jawaani Hai Deewani', 'Krrish', 'Dhoom', 'Lage Raho Munna Bhai', 'Padosan', 'Chupke Chupke',
      'Bahubali', 'RRR', 'Pushpa', 'KGF', 'Jawan', 'Pathaan', 'Animal', 'Stree', 'Bhool Bhulaiyaa', 'Tumbbad',
      'Drishyam', 'Andhadhun', 'Kahaani', 'Special 26', 'Baby', 'Uri', 'Raazi', 'Mary Kom', 'Bhaag Milkha Bhaag', 'Sultan',
      'Tiger Zinda Hai', 'Dabangg', 'Singham', 'Simmba', 'Welcome', 'Phir Hera Pheri', 'Dhamaal', 'Housefull', 'Bhagam Bhag', 'Partner',
      'Ready', 'Bodyguard', 'Kick', 'Ra.One', 'Don', 'Baazigar', 'Darr', 'Karan Arjun', 'Raja Hindustani', 'Hum Aapke Hain Koun',
      'Maine Pyar Kiya', 'Mohabbatein', 'Veer-Zaara', 'Kabir Singh', 'Aashiqui', 'Rockstar', 'Tamasha', 'Wake Up Sid', 'Ae Dil Hai Mushkil', 'Student of the Year',
      'Badhaai Ho', 'Dream Girl', 'Bala', 'English Vinglish', 'Hichki', 'Super 30', 'Chhichhore', 'Masaan', 'Newton', 'Article 15',
      'Pink', 'Piku', 'Black', 'Paa', 'Guru', 'Bunty Aur Babli', 'Koi Mil Gaya', 'Mr. India', 'Nayak', 'Gadar',
    ],
  },
  hollywood: {
    label: 'Hollywood movies',
    prompts: [
      'Titanic', 'The Lion King', 'Jurassic Park', 'Home Alone', 'Finding Nemo', 'Toy Story', 'The Matrix', 'Jaws', 'Frozen', 'Up',
      'The Dark Knight', 'Back to the Future', 'Forrest Gump', 'Inception', 'Avatar', 'Shrek', 'Spider-Man', 'The Incredibles', 'Ratatouille',
      'Star Wars', 'Harry Potter', 'Pirates of the Caribbean', 'Kung Fu Panda', 'Ghostbusters', 'Jumanji', 'The Jungle Book', 'Cars', 'Inside Out',
      'Mission Impossible', 'The Godfather', 'Rocky', 'E.T.', 'Mean Girls', 'Night at the Museum', 'Despicable Me',
      'Avengers', 'Iron Man', 'Black Panther', 'Batman', 'Superman', 'Wonder Woman', 'Joker', 'Deadpool', 'Ant-Man', 'Doctor Strange',
      'Thor', 'Guardians of the Galaxy', 'Transformers', 'Godzilla', 'King Kong', 'Aladdin', 'Beauty and the Beast', 'Cinderella', 'Moana', 'Tangled',
      'Coco', 'Brave', 'Zootopia', 'Madagascar', 'Ice Age', 'Minions', 'Monsters, Inc.', 'How to Train Your Dragon', 'The Boss Baby', 'Sing',
      'Paddington', 'Charlie and the Chocolate Factory', 'Matilda', 'The Mask', 'Men in Black', 'Independence Day', 'Interstellar', 'Gravity', 'The Martian', 'Oppenheimer',
      'Barbie', 'Dune', 'Top Gun', 'Fast and Furious', 'Speed', 'Gladiator', 'Troy', '300', 'The Mummy', 'Indiana Jones',
      'Sherlock Holmes', 'Now You See Me', 'Catch Me If You Can', 'Cast Away', 'Life of Pi', 'The Terminal', 'La La Land', 'The Sound of Music', 'Mamma Mia', 'Twilight',
      'The Hunger Games', 'The Lord of the Rings', 'The Hobbit', 'Edward Scissorhands', 'Casper', 'Free Willy', 'Baby’s Day Out', 'The Parent Trap',
    ],
  },
  animals: {
    label: 'Animals',
    prompts: [
      'Elephant', 'Kangaroo', 'Penguin', 'Giraffe', 'Monkey', 'Snake', 'Crab', 'Octopus', 'Peacock', 'Frog', 'Rabbit', 'Chicken', 'Gorilla',
      'Camel', 'Owl', 'Shark', 'Butterfly', 'Crocodile', 'Horse', 'Squirrel', 'Bat', 'Tortoise', 'Lion', 'Duck', 'Spider', 'Cow', 'Dolphin', 'Bee',
      'Tiger', 'Leopard', 'Cheetah', 'Wolf', 'Fox', 'Bear', 'Panda', 'Koala', 'Zebra', 'Rhinoceros',
      'Hippopotamus', 'Donkey', 'Goat', 'Sheep', 'Pig', 'Buffalo', 'Deer', 'Hedgehog', 'Mouse', 'Rat',
      'Cat', 'Dog', 'Hamster', 'Seal', 'Whale', 'Jellyfish', 'Starfish', 'Lobster', 'Goldfish', 'Seahorse',
      'Parrot', 'Pigeon', 'Crow', 'Eagle', 'Vulture', 'Flamingo', 'Ostrich', 'Swan', 'Turkey', 'Woodpecker',
      'Hummingbird', 'Sparrow', 'Lizard', 'Chameleon', 'Cobra', 'Python', 'Snail', 'Worm', 'Caterpillar', 'Ant',
      'Mosquito', 'Housefly', 'Cockroach', 'Ladybird', 'Grasshopper', 'Scorpion', 'Dragonfly', 'Sloth', 'Anteater', 'Skunk',
      'Otter', 'Meerkat', 'Yak', 'Mongoose', 'Porcupine', 'Walrus', 'Polar bear', 'Dinosaur', 'Dragon', 'Unicorn',
      'Bull', 'Cockerel',
    ],
  },
  actions: {
    label: 'Everyday actions',
    prompts: [
      'Brushing teeth', 'Riding a bicycle', 'Flying a kite', 'Taking a selfie', 'Sneezing', 'Swimming', 'Playing cricket', 'Doing homework',
      'Cooking pasta', 'Climbing a tree', 'Waiting for the school bus', 'Skipping rope', 'Washing dishes', 'Blowing up a balloon', 'Ironing clothes',
      'Reading a newspaper', 'Changing a light bulb', 'Walking a dog', 'Getting a haircut', 'Painting a wall', 'Writing an exam', 'Dancing at a wedding',
      'Eating a hot samosa', 'Catching a bus', 'Opening a stuck jar',
      'Making a paper plane', 'Milking a cow', 'Peeling an onion', 'Rolling chapatis', 'Threading a needle', 'Crossing a busy road', 'Riding a horse', 'Driving in traffic', 'Paying at a toll', 'Haggling with a shopkeeper',
      'Missing the bus', 'Falling asleep in class', 'Being chased by a dog', 'Swatting a mosquito', 'Putting on a sari', 'Tying shoelaces', 'Packing a suitcase', 'Assembling furniture', 'Losing a phone', 'Looking for glasses',
      'Answering a video call', 'Typing a long message', 'Doing yoga', 'Lifting weights', 'Running a race', 'Bowling a yorker', 'Taking a catch', 'Scoring a goal', 'Playing carrom', 'Playing the tabla',
      'Conducting an orchestra', 'Singing in the shower', 'Walking in the rain', 'Slipping on a banana peel', 'Opening an umbrella in the wind', 'Shivering in the cold', 'Eating something very spicy', 'Drinking hot tea', 'Eating noodles', 'Sharing an ice cream',
      'Baking a cake', 'Lighting a candle', 'Bursting a balloon', 'Opening a present', 'Planting a tree', 'Watering plants', 'Sweeping the floor', 'Hanging up washing', 'Making the bed', 'Killing a cockroach',
      'Feeding a baby', 'Playing hide and seek', 'Flying in an aeroplane', 'Rowing a boat', 'Fishing', 'Climbing a mountain', 'Building a sandcastle', 'Walking on the moon', 'Casting a spell', 'Hypnotising someone',
      'Directing traffic', 'Arresting a thief', 'Visiting the dentist', 'Getting an injection', 'Proposing marriage', 'Waiting for exam results', 'Voting', 'Taking an oath', 'Telling a ghost story', 'Being stuck in a lift',
      'Winning the lottery', 'Sleepwalking', 'Applying mehndi', 'Playing Holi', 'Lighting a diya',
    ],
  },
  objects: {
    label: 'Things',
    prompts: [
      'Umbrella', 'Toothbrush', 'Ceiling fan', 'Pressure cooker', 'Scissors', 'Ladder', 'Bicycle', 'Guitar', 'Camera', 'Telescope', 'Lipstick',
      'Remote control', 'Pencil sharpener', 'Water bottle', 'Backpack', 'Alarm clock', 'Rubber band', 'Compass box', 'Hairdryer', 'Football',
      'Sunglasses', 'Candle', 'Kite', 'Mirror', 'Rocking chair',
      'Television', 'Washing machine', 'Refrigerator', 'Microwave', 'Vacuum cleaner', 'Broom', 'Bucket', 'Mop', 'Hammer', 'Screwdriver',
      'Saw', 'Axe', 'Knife', 'Rolling pin', 'Frying pan', 'Teapot', 'Straw', 'Chopsticks', 'Tiffin box', 'Pillow',
      'Blanket', 'Mattress', 'Curtain', 'Door bell', 'Lock and key', 'Treasure chest', 'Wallet', 'Handbag', 'Necktie', 'High heels',
      'Slippers', 'Raincoat', 'Helmet', 'Gloves', 'Wristwatch', 'Earphones', 'Microphone', 'Drum', 'Flute', 'Piano',
      'Violin', 'Harmonium', 'Cricket bat', 'Badminton racket', 'Hula hoop', 'Skateboard', 'Yo-yo', 'Spinning top', 'Marbles', 'Teddy bear',
      'Jigsaw puzzle', 'Playing cards', 'Chess board', 'Dice', 'Balloon', 'Whistle', 'Trophy', 'Crown', 'Magic wand', 'Sword',
      'Bow and arrow', 'Parachute', 'Rocket', 'Helicopter', 'Submarine', 'Auto rickshaw', 'Wheelchair', 'Traffic light', 'Lighthouse', 'Binoculars',
      'Magnifying glass', 'Calculator', 'Stapler', 'Paintbrush', 'Globe', 'Thermometer',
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
