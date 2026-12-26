/** Content packs for word and party games. Kept as data so packs can grow without touching game logic. */

export const HANGMAN_CATEGORIES = {
  animals: {
    label: 'Animals',
    words: ['elephant', 'giraffe', 'kangaroo', 'penguin', 'cheetah', 'dolphin', 'octopus', 'peacock', 'squirrel', 'crocodile', 'butterfly', 'rhinoceros', 'hedgehog', 'flamingo', 'leopard', 'tortoise', 'chimpanzee', 'porcupine', 'jellyfish', 'camel', 'buffalo', 'parrot', 'scorpion', 'mongoose', 'sparrow', 'alligator', 'antelope', 'armadillo', 'baboon', 'badger', 'beaver', 'caterpillar', 'centipede', 'chameleon', 'cockroach', 'crab', 'dragonfly', 'eagle', 'earthworm', 'firefly', 'gazelle', 'gorilla', 'grasshopper', 'hippopotamus', 'hyena', 'iguana', 'jaguar', 'kingfisher', 'ladybird', 'langur', 'lizard', 'lobster', 'meerkat', 'monkey', 'nightingale', 'ostrich', 'otter', 'panther', 'pelican', 'pigeon', 'platypus', 'rabbit', 'raccoon', 'reindeer', 'salamander', 'seahorse'],
  },
  countries: {
    label: 'Countries',
    words: ['india', 'brazil', 'canada', 'australia', 'germany', 'argentina', 'egypt', 'japan', 'mexico', 'nigeria', 'portugal', 'singapore', 'thailand', 'norway', 'kenya', 'indonesia', 'switzerland', 'bangladesh', 'vietnam', 'morocco', 'netherlands', 'nepal', 'iceland', 'peru', 'greece', 'afghanistan', 'austria', 'belgium', 'bhutan', 'bolivia', 'cambodia', 'chile', 'china', 'colombia', 'croatia', 'cuba', 'denmark', 'ethiopia', 'finland', 'france', 'ghana', 'hungary', 'iraq', 'ireland', 'italy', 'jamaica', 'jordan', 'kuwait', 'lebanon', 'madagascar', 'malaysia', 'maldives', 'mongolia', 'myanmar', 'oman', 'pakistan', 'philippines', 'poland', 'qatar', 'romania', 'russia', 'senegal', 'spain', 'sweden', 'turkey', 'uganda', 'ukraine'],
  },
  food: {
    label: 'Food',
    words: ['biryani', 'samosa', 'dosa', 'pizza', 'noodles', 'chocolate', 'pancake', 'jalebi', 'sandwich', 'burger', 'icecream', 'popcorn', 'paneer', 'idli', 'momos', 'pasta', 'gulabjamun', 'khichdi', 'pakora', 'lasagna', 'cupcake', 'omelette', 'rasgulla', 'vadapav', 'sushi', 'barfi', 'bhel puri', 'butter chicken', 'chapati', 'cheesecake', 'chutney', 'coconut', 'cornflakes', 'croissant', 'cutlet', 'dhokla', 'doughnut', 'falafel', 'french fries', 'fried rice', 'garlic bread', 'halwa', 'hot chocolate', 'jackfruit', 'kachori', 'kebab', 'kulfi', 'lassi', 'lemonade', 'manchurian', 'marshmallow', 'masala dosa', 'milkshake', 'muffin', 'mushroom', 'naan', 'pani puri', 'paratha', 'pickle', 'pineapple', 'poha', 'pomegranate', 'pulao', 'rajma', 'sambar', 'spaghetti', 'spring roll', 'strawberry', 'tandoori', 'toffee', 'upma', 'uttapam', 'waffle', 'watermelon'],
  },
  school: {
    label: 'School',
    words: ['blackboard', 'notebook', 'sharpener', 'eraser', 'compass', 'protractor', 'headmaster', 'assembly', 'homework', 'timetable', 'uniform', 'library', 'canteen', 'playground', 'examination', 'geography', 'chemistry', 'stapler', 'backpack', 'attendance', 'recess', 'principal', 'classroom', 'dictionary', 'scholarship', 'admission', 'algebra', 'alphabet', 'astronomy', 'auditorium', 'bell', 'bench', 'biology', 'bookshelf', 'calculator', 'calendar', 'cardboard', 'certificate', 'chalk', 'computer', 'corridor', 'crayon', 'debate', 'detention', 'diary', 'duster', 'economics', 'envelope', 'equation', 'farewell', 'geometry', 'globe', 'grammar', 'graduation', 'history', 'hostel', 'hall ticket', 'ink', 'laboratory', 'lunchbox', 'magazine', 'marksheet', 'microscope', 'monitor', 'multiplication', 'number line', 'orchestra', 'paintbrush', 'paperclip', 'physics', 'projector', 'quiz', 'report card', 'rucksack', 'science fair', 'semester', 'spelling bee', 'staff room', 'syllabus', 'teacher', 'textbook', 'vacation', 'whiteboard'],
  },
  sports: {
    label: 'Sports',
    words: ['cricket', 'football', 'badminton', 'kabaddi', 'hockey', 'basketball', 'tennis', 'volleyball', 'swimming', 'wrestling', 'archery', 'cycling', 'marathon', 'gymnastics', 'chess', 'boxing', 'carrom', 'skating', 'athletics', 'squash', 'baseball', 'rowing', 'karate', 'snooker', 'fencing', 'arm wrestling', 'bowling', 'canoeing', 'climbing', 'croquet', 'curling', 'darts', 'deadlift', 'discus throw', 'diving', 'dodgeball', 'equestrian', 'figure skating', 'formula one', 'free kick', 'golf', 'goalkeeper', 'handball', 'high jump', 'hurdles', 'ice hockey', 'javelin', 'judo', 'kayaking', 'kho kho', 'lacrosse', 'long jump', 'medal', 'netball', 'penalty', 'polo', 'pole vault', 'racing', 'referee', 'relay race', 'rugby', 'sailing', 'scoreboard', 'shooting', 'skiing', 'skipping', 'sprint', 'stadium', 'surfing', 'table tennis', 'taekwondo', 'triathlon', 'trophy', 'tug of war', 'umpire', 'weightlifting', 'wicket', 'yoga'],
  },
} as const;
export type HangmanCategory = keyof typeof HANGMAN_CATEGORIES;

export const TWENTY_Q_SECRETS: Record<'person' | 'place' | 'animal' | 'thing', string[]> = {
  person: ['a teacher', 'a pilot', 'a doctor', 'a chef', 'an astronaut', 'a cricketer', 'a magician', 'a firefighter', 'a farmer', 'a detective', 'a nurse', 'a singer', 'a tailor', 'a police officer', 'a dentist', 'a painter', 'a king', 'a clown', 'a soldier', 'a bus driver', 'a pirate', 'a ghost', 'a barber', 'a judge', 'a baby'],
  place: ['a library', 'a beach', 'a railway station', 'a zoo', 'a hospital', 'a cinema hall', 'a desert', 'the moon', 'a temple', 'a stadium', 'an airport', 'a park', 'a museum', 'a kitchen', 'a farm', 'a jungle', 'a school', 'a swimming pool', 'a castle', 'a prison', 'an island', 'a mountain', 'a hotel', 'a market', 'a haunted house'],
  animal: ['an elephant', 'a penguin', 'a snake', 'a cat', 'a shark', 'a parrot', 'a camel', 'a frog', 'an owl', 'a tiger', 'a dog', 'a horse', 'a cow', 'a peacock', 'a monkey', 'a giraffe', 'a dolphin', 'a crocodile', 'a rabbit', 'a butterfly', 'a bat', 'a tortoise', 'a mosquito', 'a spider', 'a hen'],
  thing: ['an umbrella', 'a pencil', 'a bicycle', 'a mirror', 'a laptop', 'a pressure cooker', 'a kite', 'a football', 'a clock', 'a toothbrush', 'a guitar', 'a book', 'a chair', 'a mobile phone', 'a refrigerator', 'a pillow', 'a pair of glasses', 'a candle', 'a knife', 'an aeroplane', 'a school bag', 'a television', 'a cricket bat', 'a ring', 'a balloon'],
};

export const DRAWING_WORDS = {
  easy: ['sun', 'house', 'tree', 'cat', 'fish', 'car', 'ball', 'star', 'cup', 'apple', 'kite', 'boat', 'moon', 'flower', 'book', 'chair', 'hat', 'clock', 'bird', 'umbrella', 'egg', 'shoe', 'key', 'door', 'bed', 'pen', 'leaf', 'cloud', 'bus', 'train', 'bell', 'drum', 'duck', 'frog', 'ant', 'heart', 'banana', 'mango', 'candle', 'bottle', 'spoon', 'glasses', 'ring', 'sock', 'tent', 'snail', 'pencil', 'ladder', 'balloon', 'crown', 'carrot', 'phone', 'lamp', 'window', 'bread', 'cake', 'dog', 'cow', 'goat', 'spider', 'arm', 'baby', 'bag', 'bat', 'bee', 'belt', 'bone', 'bowl', 'box', 'branch', 'bridge', 'broom', 'brush', 'bucket', 'button', 'cap', 'chalk', 'cheese', 'cherry', 'circle', 'coat', 'coconut', 'coin', 'comb', 'cookie', 'crab', 'desk', 'dice', 'dress', 'ear', 'envelope', 'eye', 'face', 'fan', 'feather', 'fence', 'finger', 'fire', 'flag', 'foot', 'fork', 'glove', 'grapes', 'grass', 'guava', 'hammer', 'hand', 'hen', 'hill', 'horse', 'jar', 'jug', 'kettle', 'knife', 'leg', 'lemon', 'letter', 'lion', 'lips', 'lock', 'milk', 'mouse', 'mouth', 'mug', 'nail', 'neck', 'nest', 'nose', 'onion', 'orange', 'owl', 'paint', 'pan', 'paper', 'parrot', 'peacock feather', 'pear', 'pig', 'pillow', 'plate', 'pond', 'pot', 'potato', 'rabbit', 'rain', 'river', 'road', 'rope', 'rose', 'ruler', 'saw', 'shell', 'ship', 'shirt', 'skirt', 'snake', 'soap', 'sofa', 'square', 'stairs', 'stick', 'stone', 'strawberry', 'sweet', 'table', 'tail', 'tap', 'tie', 'tomato', 'tongue', 'tooth', 'towel', 'toy', 'triangle', 'turtle', 'vase', 'violin', 'wall', 'watch', 'water', 'watermelon', 'well', 'wheel', 'whistle', 'wing', 'worm', 'zip', 'arrow', 'bangle', 'bulb', 'crayon', 'dosa', 'eraser', 'garland', 'idli', 'jalebi', 'laddu', 'mat', 'matka', 'mosquito', 'lizard', 'mirror', 'notebook', 'pigeon', 'plane', 'roti', 'slippers', 'stool', 'swing', 'tiffin box', 'torch', 'tray', 'truck', 'turban'],
  medium: ['bicycle', 'rainbow', 'snowman', 'rocket', 'guitar', 'butterfly', 'castle', 'elephant', 'pizza', 'robot', 'lighthouse', 'scissors', 'mountain', 'camera', 'dinosaur', 'cricket bat', 'auto rickshaw', 'ice cream', 'telescope', 'helicopter', 'penguin', 'octopus', 'giraffe', 'kangaroo', 'pineapple', 'sandwich', 'mermaid', 'pirate', 'tractor', 'skateboard', 'headphones', 'backpack', 'toothbrush', 'peacock', 'samosa', 'temple', 'windmill', 'cactus', 'anchor', 'treehouse', 'carrom board', 'paper boat', 'school bag', 'sunflower', 'igloo', 'compass', 'microphone', 'hammock', 'fire engine', 'scarecrow', 'trophy', 'popcorn', 'chess', 'tortoise', 'jellyfish', 'submarine', 'campfire', 'calculator', 'hot air balloon', 'accordion', 'airport', 'alien', 'ambulance', 'angel', 'aquarium', 'astronaut', 'axe', 'badminton', 'bandage', 'barbecue', 'basket', 'bathtub', 'beehive', 'binoculars', 'biryani', 'blackboard', 'bow and arrow', 'bowling', 'boxing gloves', 'bride', 'broken heart', 'bulldozer', 'bullet train', 'bullock cart', 'camel', 'candy floss', 'caterpillar', 'ceiling fan', 'chandelier', 'chimney', 'chopsticks', 'circus', 'clown', 'cobra', 'coconut tree', 'compass box', 'cooker', 'crane', 'cricket stumps', 'crocodile', 'cupcake', 'cycle rickshaw', 'deer', 'diamond', 'dolphin', 'donkey', 'doughnut', 'dragon', 'drone', 'eagle', 'earphones', 'elevator', 'escalator', 'ferris wheel', 'flute', 'football', 'fountain', 'fox', 'frying pan', 'ghost', 'globe', 'goalpost', 'golf', 'gorilla', 'hairdryer', 'harmonium', 'hedgehog', 'high heels', 'hockey stick', 'honey', 'horseshoe', 'iron', 'ironing board', 'island', 'joker', 'juice', 'keyboard', 'king', 'kite string', 'ladybird', 'lantern', 'laptop', 'lawn mower', 'lift', 'lipstick', 'lobster', 'locket', 'magnet', 'mango tree', 'maze', 'medal', 'metro train', 'mic stand', 'milkshake', 'monkey', 'mosque', 'motorbike', 'moustache', 'mushroom', 'necklace', 'ninja', 'noodles', 'origami', 'ostrich', 'paint brush', 'palm tree', 'panda', 'pani puri', 'parrot cage', 'passport', 'petrol pump', 'piano', 'piggy bank', 'pillow cover', 'pirate ship', 'plug', 'polar bear', 'police car', 'pumpkin', 'puppet', 'puzzle', 'queen', 'racing car', 'radio', 'rain boots', 'rangoli', 'remote control', 'rhinoceros', 'rocking chair', 'roller skates', 'sari', 'satellite', 'saxophone', 'school bell', 'scooter', 'seesaw', 'sewing machine', 'shark', 'shield', 'shower', 'sitar', 'skeleton', 'slide', 'sling bag', 'snowflake', 'soap bubble', 'spider web', 'stethoscope', 'strainer', 'suitcase', 'sunglasses', 'sword', 'tabla', 'taj mahal', 'taxi', 'teapot', 'teddy bear', 'television', 'tiger', 'toaster', 'toilet', 'traffic light', 'treasure chest', 'trumpet', 'typewriter', 'unicorn', 'vacuum cleaner', 'vending machine', 'volleyball', 'waffle', 'walking stick', 'washing machine', 'watering can', 'whale', 'wheelbarrow', 'wheelchair', 'wig', 'witch', 'wizard', 'yo-yo', 'zebra'],
  hard: ['traffic jam', 'homework', 'birthday party', 'thunderstorm', 'treasure map', 'roller coaster', 'school bus', 'firework', 'haunted house', 'time machine', 'parachute', 'volcano', 'tug of war', 'hopscotch', 'jigsaw puzzle', 'magnifying glass', 'tightrope', 'spaceship', 'waterfall', 'fortune teller', 'monsoon', 'sleepover', 'stage fright', 'lunch break', 'sunburn', 'power cut', 'exam result', 'traffic police', 'wedding', 'cricket match', 'hide and seek', 'shooting star', 'black hole', 'lost and found', 'night shift', 'snakes and ladders', 'news reader', 'deep sea diver', 'mirror maze', 'class monitor', 'pillow fight', 'loud alarm', 'fashion show', 'echo', 'gravity', 'hiccup', 'daydream', 'nightmare', 'invisible man', 'rush hour', 'standing ovation', 'jet lag', 'brain freeze', 'photobomb', 'sandcastle', 'bungee jump', 'magic trick', 'last bench', 'kite festival', 'water balloon', 'air hostess', 'allergy', 'alphabet soup', 'applause', 'april fool', 'archaeologist', 'auction', 'autograph', 'avalanche', 'backache', 'balance', 'bargain', 'bedtime story', 'best friends', 'birthday wish', 'blackout', 'blind spot', 'board exam', 'bodyguard', 'body language', 'brainstorm', 'broken phone', 'bus stop', 'call centre', 'camping', 'cheating in exam', 'childhood', 'chinese whispers', 'climate change', 'clumsy', 'comedy show', 'coming soon', 'competition', 'copycat', 'couch potato', 'crossroads', 'crowded train', 'cyclone', 'dance class', 'dandruff', 'deadline', 'deja vu', 'democracy', 'desert island', 'detective', 'diet', 'dizzy', 'double decker', 'dress rehearsal', 'dust storm', 'earthquake', 'eclipse', 'election', 'electric shock', 'emergency exit', 'evolution', 'eyewitness', 'family tree', 'farewell', 'fast food', 'final whistle', 'finger painting', 'fire drill', 'first aid', 'first day of school', 'fitness', 'flash mob', 'flood', 'food fight', 'forgetful', 'fossil', 'free wifi', 'friendship band', 'full moon', 'garage sale', 'ghost town', 'global warming', 'goosebumps', 'gossip', 'graduation', 'group photo', 'growing up', 'guard of honour', 'haircut', 'half time', 'hand cricket', 'heatwave', 'heavy traffic', 'hibernation', 'high tide', 'hitchhike', 'home alone', 'honeymoon', 'hostel life', 'hypnotise', 'idea', 'identity card', 'independence day', 'insomnia', 'interval', 'invisible', 'itchy', 'jackpot', 'job interview', 'juggling', 'karaoke', 'landslide', 'late for class', 'laundry day', 'lazy sunday', 'left handed', 'library silence', 'long queue', 'lost luggage', 'lottery', 'loudspeaker', 'marathon', 'mask', 'midnight snack', 'mind reader', 'mirage', 'missed call', 'morning walk', 'motion sickness', 'moving house', 'music festival', 'nap time', 'no parking', 'northern lights', 'office party', 'old age', 'on the phone', 'online class', 'opposite', 'out of balance', 'outer space', 'overtime', 'package delivery', 'paparazzi', 'parallel parking', 'parents meeting', 'password', 'peer pressure', 'pickpocket', 'plot twist', 'pocket money', 'pollution', 'population', 'power nap', 'prank call', 'procession', 'punishment', 'quicksand', 'race against time', 'rain dance', 'recess', 'recycling', 'retirement', 'reunion', 'road trip', 'rock concert', 'room service', 'rumour', 'runaway train', 'sandstorm', 'save water', 'science fair', 'second hand', 'secret agent', 'seat belt', 'selfie', 'shadow puppet', 'shipwreck', 'shopping spree', 'sixth sense', 'sleepwalking', 'slow motion', 'snowball fight', 'social media', 'speed breaker', 'staring contest', 'stomach ache', 'street food', 'stuck in lift', 'summer camp', 'sunrise', 'superstition', 'surprise party', 'survival', 'sweet tooth', 'talent show', 'teamwork', 'tiptoe', 'toothache', 'tourist', 'traffic signal', 'train journey', 'treasure hunt', 'tuition class', 'ugly duckling', 'under construction', 'unlucky', 'vacation', 'ventriloquist', 'video call', 'village fair', 'vote', 'wake up call', 'water balloon fight', 'weather forecast', 'weekend', 'weightlifting', 'wild goose chase', 'window shopping', 'yawn', 'zombie'],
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
  'My neighbour’s parrot has started giving people cricket advice',
  'The lift only stops at the floor you are thinking about',
  'Nobody told the ghost that the house had been sold',
  'Our bus driver sings opera whenever the light turns red',
  'The missing sock has opened a small shop in the washing machine',
  'Grandfather says the mango tree was planted by a retired pirate',
  'The librarian keeps a crocodile under the desk for noisy people',
  'Two pigeons are renting the balcony and refuse to pay',
  'The birthday cake was delivered to a very happy goat',
  'Someone painted the principal’s car with bright yellow polka dots',
  'The astronaut forgot his lunch and went back for the pickle',
  'A sleepy tiger is guarding the last packet of biscuits',
  'The headmaster’s wig flew away during the morning prayer',
  'My uncle claims he taught the kangaroos how to jump',
  'The moon is closed on Tuesdays for cleaning and repairs',
  'Eleven monkeys stole the wedding band’s trumpets last night',
  'The dentist has a sweet shop on the other side of the road',
  'Every Friday the statues in the park swap places',
  'The cat signed for a parcel addressed to the dog',
  'The school bell rings by itself when somebody tells a lie',
  'Three grandmothers beat the army team at tug of war',
  'The dragon in the basement is allergic to dust',
  'Please return the borrowed ladder before the giant wakes up',
  'The magician pulled a samosa out of the mayor’s ear',
  'Rahul’s kite is now officially a small aeroplane',
  'The snowman asked for directions to the nearest beach',
  'The hostel cook has a secret recipe for invisible curry',
  'An octopus applied for eight jobs and got every one',
  'The train was late because a cow wanted the window seat',
  'My shoes had an argument and now they walk in different directions',
  'The king traded his crown for a plate of hot pakoras',
  'A detective is looking for whoever ate the evidence',
  'The clock in the hall runs backwards when it rains',
  'The tortoise won the marathon but nobody waited to see it',
  'Aunty’s pressure cooker whistles only old film songs',
  'The scarecrow has quit and joined a rock band',
  'Seven left-handed barbers live on the same crooked street',
  'The submarine got stuck in the hotel swimming pool',
  'The watchman reads bedtime stories to the street dogs',
  'The robot blushed when the toaster asked it to dance',
  'Someone replaced the exam papers with menu cards',
  'The balloon seller floated away and sent us a postcard',
  'The photocopier makes one extra copy for the ghost',
  'My cousin trained a snail to deliver urgent letters',
  'The mountain moved two steps left to see the parade',
  'The jalebi is a straight line that lost its way',
  'A polite burglar left a thank you note and some flowers',
  'The umbrella refuses to open unless you say please',
  'The goalkeeper caught a cold instead of the ball',
  'All the chairs in the staff room face the wrong way on purpose',
];

export const MEMORY_SYMBOLS = ['🍎', '🚀', '🐯', '🎈', '⚽', '🌈', '🎸', '🍕', '🦋', '🌵', '🍩', '🐙', '🎩', '🪁', '🍉', '🦄', '🚲', '🧩', '🎯', '🐢', '🍦', '⭐', '🏏', '🔔'];
