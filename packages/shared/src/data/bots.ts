/** What bots know. Plain data, so it can grow without touching any game logic. */

/** Name Place Animal Thing: category → space-separated answers (underscore = space). Looked up by first letter. */
const BANK_RAW: Record<string, string> = {
  name: 'Aarav Ananya Arjun Bhavya Bharat Bina Chetan Charu Chitra Deepa Dev Diya Esha Ekta Eshan Farhan Fatima Feroz Gauri Gopal Geeta Harsh Hema Hari Ishaan Indu Isha Jaya Jatin Juhi Kavya Karan Kiran Lakshmi Leela Lalit Meera Mohan Manoj Neha Nikhil Nisha Om Ojas Omkar Priya Pooja Pranav Qasim Quentin Rohan Riya Ravi Sana Suresh Sneha Tara Tarun Tanvi Uma Uday Usha Varun Vidya Vikram Waseem Wendy Xavier Yash Yamini Zara Zoya',
  place: 'Agra Assam Ahmedabad Bengaluru Bhopal Bihar Chennai Chandigarh Cochin Delhi Dehradun Darjeeling Egypt Ernakulam Erode France Faridabad Goa Guwahati Gujarat Hyderabad Haridwar Hampi Indore Imphal Italy Jaipur Jodhpur Japan Kolkata Kochi Kanpur Lucknow Ladakh London Mumbai Mysuru Madurai Nagpur Nashik Nepal Ooty Odisha Oman Pune Patna Panaji Qatar Quebec Ranchi Raipur Rajkot Surat Shimla Srinagar Thane Tirupati Tokyo Udaipur Ujjain Uganda Varanasi Vijayawada Visakhapatnam Warangal Wayanad Wales Xian Yemen York Zambia Zurich',
  animal: 'antelope alligator ant bear buffalo bat camel cat cheetah deer dog dolphin elephant eagle eel fox frog falcon giraffe goat gorilla horse hippo hyena iguana impala ibex jackal jaguar jellyfish kangaroo koala kingfisher lion leopard lizard monkey moose mongoose newt nightingale narwhal owl ostrich otter panda peacock penguin quail quokka rabbit rhino rat snake sheep squirrel tiger turtle toad urchin urial vulture viper wolf whale walrus xerus yak zebra',
  thing: 'apron alarm axe ball bottle bag chair clock candle desk drum door eraser envelope earphones fan fork flute glass guitar glue hammer hat helmet iron ink ice_tray jug jar jacket key kettle kite lamp ladder lock mirror mug marker notebook needle napkin oven oar pencil plate pillow quilt quill ruler rope ring spoon scissors stapler table torch towel umbrella utensil vase vessel violin wallet watch whistle xylophone yoyo yarn zip',
  food: 'aloo_paratha apple_pie biryani burger chaat curry dosa dal egg_curry falooda fries gulab_jamun garlic_naan halwa honey idli ice_cream jalebi jam kheer kebab lassi laddu momos masala_dosa noodles naan omelette onion_bhaji pizza paneer quiche rasgulla rajma samosa sambar tikka tacos upma uttapam vada_pav vermicelli waffle wrap yoghurt zarda',
  movie: 'Avatar Andaz_Apna_Apna Barfi Bahubali Coco Cars Chupke_Chupke Dangal Dhoom Don Encanto English_Vinglish Frozen Fukrey Gravity Golmaal Hera_Pheri Hugo Inception Iqbal Jaws Jumanji Kung_Fu_Panda Krrish Lagaan Luca Matrix Moana Nemo Neerja Oppenheimer Oh_My_God Padosan PK Queen Quick_Gun_Murugun Ratatouille Rocky Sholay Shrek Swades Titanic Tangled Up Uri Vertigo Veer_Zaara Wonder Wall-E Yaadein Zootopia',
  brand: 'Adidas Amul Bata Boat Colgate Cadbury Dell Dabur Emami Fevicol Ford Godrej Google Honda Haldiram Intel Infosys Jeep Jio Kingfisher Kia LG Lakme Maruti Maggi Nike Nestle Oneplus Oreo Parle Pepsi Quaker Raymond Reebok Samsung Sony Tata Titan Uniqlo Vivo Volvo Wipro Woodland Xiaomi Yamaha Zomato',
  colour: 'amber azure black blue brown crimson cyan denim emerald fuchsia green gold grey hazel indigo ivory jade khaki lavender lime magenta maroon navy olive orange pink purple quartz red ruby silver scarlet teal turquoise umber violet white yellow',
  profession: 'actor architect baker barber chef carpenter doctor dentist engineer electrician farmer firefighter gardener guard hairdresser hacker inspector illustrator judge journalist kindergarten_teacher lawyer librarian mechanic musician nurse nutritionist officer optician pilot plumber quality_analyst reporter researcher scientist soldier teacher tailor umpire usher vet waiter writer youtuber zoologist',
  sport: 'archery athletics badminton basketball boxing cricket cycling chess diving darts equestrian fencing football golf gymnastics hockey handball ice_skating javelin judo kabaddi karate kho_kho lacrosse long_jump marathon mountaineering netball open_water_swimming polo pool quad_biking rowing rugby swimming squash skating tennis table_tennis ultimate_frisbee volleyball wrestling weightlifting yoga zorbing',
  fruit: 'apple apricot avocado banana blueberry cherry chikoo coconut custard_apple date dragon_fruit elderberry fig grape guava honeydew ice_apple jackfruit jamun kiwi kumquat lemon lychee mango mulberry melon nectarine orange papaya pineapple pear plum quince raspberry strawberry sitaphal tangerine tamarind ugli_fruit watermelon wood_apple yuzu',
  country: 'Australia Argentina Bangladesh Brazil Bhutan Canada China Cuba Denmark Egypt Ethiopia Finland France Fiji Germany Ghana Greece Hungary Haiti India Iran Italy Ireland Japan Jamaica Jordan Kenya Kuwait Laos Lebanon Malaysia Mexico Morocco Nepal Norway Nigeria Oman Pakistan Peru Poland Qatar Russia Romania Spain Sweden Singapore Thailand Turkey Tanzania Uganda Ukraine Vietnam Yemen Zambia Zimbabwe',
};

const bank: Record<string, Record<string, string[]>> = {};
for (const [cat, words] of Object.entries(BANK_RAW))
  for (const raw of words.split(' ')) {
    const w = raw.replace(/_/g, ' ');
    ((bank[cat] ??= {})[w[0]!.toUpperCase()] ??= []).push(w);
  }

/** Known answers for a category + letter (custom categories the bots don't know return nothing). */
export function knownAnswers(category: string, letter: string): string[] {
  const c = category.toLowerCase().trim().replace(/s$/, '');
  const key = c === 'city' || c === 'cit' ? 'place' : c === 'object' ? 'thing' : c === 'color' ? 'colour' : c === 'job' ? 'profession' : c === 'countrie' ? 'country' : c === 'film' ? 'movie' : c;
  return bank[key]?.[letter.toUpperCase()] ?? [];
}

/** Everyday words bots reach for first in Word Chain. */
export const EVERYDAY_NOUNS: readonly string[] = ['animal', 'thing', 'food', 'profession', 'fruit', 'colour'].flatMap((c) => Object.values(bank[c]!).flat()).filter((w) => /^[a-z]+$/.test(w));

/** Antakshari: song titles bots can offer, by first letter. Titles only. */
const SONGS_RAW =
  'Aaj Phir Jeene Ki Tamanna Hai|Ajeeb Dastan Hai Yeh|Aa Chal Ke Tujhe|Aankhon Hi Aankhon Mein|Babuji Dheere Chalna|Bade Achhe Lagte Hain|Baharon Phool Barsao|Chura Liya Hai Tumne|Chalte Chalte|Chaudhvin Ka Chand Ho|Dum Maro Dum|Dil Cheez Kya Hai|Dekha Ek Khwab|Ek Ladki Ko Dekha|Ek Pyar Ka Nagma Hai|Eena Meena Deeka|Falak Tak|Gulabi Aankhen|Gaata Rahe Mera Dil|Gali Mein Aaj Chand Nikla|Hawa Hawai|Hai Apna Dil To Awara|Hum Tum|Inteha Ho Gayi|In Aankhon Ki Masti|Jai Ho|Jaane Kahan Gaye Woh Din|Jeena Yahan Marna Yahan|Kabhi Kabhi Mere Dil Mein|Khaike Paan Banaraswala|Kal Ho Naa Ho|Lag Ja Gale|Likhe Jo Khat Tujhe|Lakdi Ki Kaathi|Mere Sapno Ki Rani|Mera Joota Hai Japani|Mehbooba Mehbooba|Neele Neele Ambar Par|Na Jaane Kyun|Nadiya Chale Chale Re|O Mere Dil Ke Chain|O Saathi Re|Om Shanti Om|Pehla Nasha|Papa Kehte Hain|Pal Pal Dil Ke Paas|Roop Tera Mastana|Rang Barse|Rimjhim Gire Sawan|Suhana Safar Aur Yeh Mausam|Sar Jo Tera Chakraye|Saare Jahan Se Achha|Tere Bina Zindagi Se|Tujhe Dekha To|Taare Zameen Par|Udi Udi Jaye|Udhar Tum Haseen Ho|Vande Mataram|Woh Shaam Kuch Ajeeb Thi|Waada Karo|Yeh Dosti Hum Nahi Todenge|Yeh Raatein Yeh Mausam|Yaad Aa Rahi Hai|Zindagi Ek Safar Hai Suhana|Zara Sa Jhoom Loon Main|Fifty Fifty|Bella Ciao|Clementine|Greensleeves|Jingle Bells|Row Row Row Your Boat|Yankee Doodle|Amazing Grace|Edelweiss|Isle of Capri|Kumbaya|Oh Susanna|Vincent|Volare|Umbrella|Under Pressure|Imagine|Hello|Lean On Me|Uptown Girl|Vaaste|Nagada Sang Dhol|Tum Hi Ho|Raabta|Ilahi|Ghoomar|Badtameez Dil|Gerua|Agar Tum Saath Ho|Dil Se Re|Enna Sona|Humma Humma|Iktara|Phir Se Ud Chala|Senorita|Lungi Dance|Matargashti';
export const SONG_TITLES: readonly string[] = SONGS_RAW.split('|');

/** Emoji clues a bot actor uses, and a bot guesser reads. Keyed by lower-case prompt. */
const CLUES_RAW: Record<string, string> = {
  sholay: '🔫🔥❤️🚂', 'dilwale dulhania le jayenge': '🚂❤️💍', lagaan: '🏏🌧️🏆', '3 idiots': '📚🤣🏫', 'kuch kuch hota hai': '❤️🏀🏫', 'taare zameen par': '⭐👶📚', dangal: '🏆💪👧', 'zindagi na milegi dobara': '🚗✈️🌊',
  'chak de india': '🏆🏑📣', 'munna bhai mbbs': '🏫😀📚', 'andaz apna apna': '💰🤣💍', 'hera pheri': '💰🤣🏠', 'jab we met': '🚂❤️😀', 'rang de basanti': '🔥✈️❤️', queen: '👑✈️❤️', barfi: '❤️🤫🚲', pk: '👽🙏❓', 'gully boy': '🎵🏙️🔥',
  swades: '🚀🏠💡', 'kabhi khushi kabhie gham': '😀😢🏠', 'om shanti om': '🎬👻🔥', 'dil chahta hai': '❤️🚗🌊', 'mughal-e-azam': '👑❤️🗡️', 'mother india': '😢🌳🔫', golmaal: '🤣🏠🔁', 'bajrangi bhaijaan': '👶🐒❤️', 'kal ho naa ho': '❤️😢🏙️',
  devdas: '😢❤️🔥', 'jodhaa akbar': '👑❤️🐘', 'yeh jawaani hai deewani': '✈️❤️⛰️', krrish: '🦸🌳✈️', dhoom: '🚲💰👮', 'lage raho munna bhai': '🤣👴📚', padosan: '🎵🏠❤️', 'chupke chupke': '🤫🤣🌳',
  titanic: '🚢❄️❤️', 'the lion king': '🦁👑🌳', 'jurassic park': '🐍🌳😱', 'home alone': '🏠👶💰', 'finding nemo': '🐟🌊❓', 'toy story': '🤖🚀👶', 'the matrix': '💊🤖🔢', jaws: '🦈🌊😱', frozen: '❄️👑🎵', up: '🏠⬆️👴',
  'the dark knight': '🦇🌙🏙️', 'back to the future': '🚗🕰️⚡', 'forrest gump': '🏃🍫❤️', inception: '😴🔁🏙️', avatar: '👽🌳💧', shrek: '😀🐱👑', 'spider-man': '🦸🏙️🕷️', 'the incredibles': '🦸🏠🔥', ratatouille: '🐀🍕😀',
  'star wars': '⭐🗡️🚀', 'harry potter': '🧙⚡🏫', 'pirates of the caribbean': '🚢💀💰', 'kung fu panda': '🐼👊🍜', ghostbusters: '👻🔫🚗', jumanji: '🎲🦁🐘', 'the jungle book': '👶🐯🐍', cars: '🚗🏆🔥', 'inside out': '😀😢😡',
  'mission impossible': '💣🕰️🤫', 'the godfather': '👴🔫🌹', rocky: '👊🏆⬆️', 'e.t.': '👽🚲🌙', 'mean girls': '👧😡🏫', 'night at the museum': '🌙🦖🔑', 'despicable me': '🌙💰👶',
  elephant: '🐘⬆️🌳', kangaroo: '⬆️⬇️👶', penguin: '🐧❄️🌊', giraffe: '⬆️🌳🔢', monkey: '🐒🍌🌳', snake: '🐍🌳😱', crab: '⬅️➡️🌊', octopus: '🌊🔢🐟', peacock: '🌈🐔🌧️', frog: '💧⬆️⬇️', rabbit: '🥕⬆️❄️', chicken: '🐔🏠🥚', gorilla: '🐒🌳😡',
  camel: '🏝️🥵⛰️', owl: '🌙👀🌳', shark: '🦈🌊😱', butterfly: '🦋🌹🌈', crocodile: '💧😱🌳', horse: '🏆👑🐎', squirrel: '🌳⬆️🥜', bat: '🌙⬇️👻', tortoise: '👴🏠🕰️', lion: '🦁👑🌳', duck: '💧🐔🟡', spider: '😱🔢🏠', cow: '🥛🌳🏠', dolphin: '🐟⬆️😀', bee: '🌹🍯⚡',
  'brushing teeth': '😀💧🌙', 'riding a bicycle': '🚲➡️🔁', 'flying a kite': '⬆️🌈🌳', 'taking a selfie': '📷😀❤️', sneezing: '🤢💧❗', swimming: '💧🌊➡️', 'playing cricket': '🏏🏆⬆️', 'doing homework': '📚✏️😴', 'cooking pasta': '🔥🍕💧', 'climbing a tree': '🌳⬆️🐒',
  'waiting for the school bus': '🏫🚗🕰️', 'skipping rope': '⬆️⬇️🔁', 'washing dishes': '💧🍕🔁', 'blowing up a balloon': '🎈⬆️🌬️', 'ironing clothes': '🔥👕➡️', 'reading a newspaper': '📚👴🏠', 'changing a light bulb': '💡⬆️🔁', 'walking a dog': '🐶🌳➡️',
  'getting a haircut': '✂️😀🕰️', 'painting a wall': '🌈🏠⬆️', 'writing an exam': '✏️🏫😱', 'dancing at a wedding': '💍🎵😀', 'eating a hot samosa': '🔥😱🍕', 'catching a bus': '🚗🕰️➡️', 'opening a stuck jar': '😡🔁❗',
  umbrella: '🌧️💧⬆️', toothbrush: '😀💧🔁', 'ceiling fan': '🏠⬆️🔁', 'pressure cooker': '🔥❗🏠', scissors: '✂️➖📚', ladder: '⬆️🏠🌳', bicycle: '🚲➡️🔁', guitar: '🎸🎵❤️', camera: '📷😀⭐', telescope: '⭐🌙👀', lipstick: '😍💋🌹',
  'remote control': '🎬🔢🏠', 'pencil sharpener': '✏️🔁🏫', 'water bottle': '💧🥵🏫', backpack: '🏫📚⛰️', 'alarm clock': '🕰️😴❗', 'rubber band': '🔁➡️⬅️', 'compass box': '✏️🏫🔢', hairdryer: '🔥💧🔁', football: '⚽🏆➡️', sunglasses: '☀️😀🏝️', candle: '🔥💡🌙', kite: '⬆️🌈⭐', mirror: '👀😀🔁', 'rocking chair': '👴🔁😴',
};
export const hasClues = (prompt: string) => prompt.toLowerCase() in CLUES_RAW;
export const charadesClues = (prompt: string): string[] => [...(CLUES_RAW[prompt.toLowerCase()] ?? '❓⭐').matchAll(/\p{Extended_Pictographic}️?/gu)].map((m) => m[0]);

/**
 * 20 Questions: yes/no facts about the built-in secrets. `yes` lists the secrets it's true for
 * (without a/an/the). `ask` matches a question a person might type.
 */
export interface Fact { q: string; ask: RegExp; yes: string; some?: string }
export const FACTS: readonly Fact[] = [
  { q: 'Is it alive?', ask: /\b(alive|living|breath|live thing)\b/, yes: 'teacher pilot doctor chef astronaut cricketer magician firefighter farmer detective elephant penguin snake cat shark parrot camel frog owl tiger nurse singer tailor police_officer dentist painter king clown soldier bus_driver pirate barber judge baby dog horse cow peacock monkey giraffe dolphin crocodile rabbit butterfly bat tortoise mosquito spider hen', some: 'ghost jungle' },
  { q: 'Is it a person?', ask: /\b(person|human|man|woman|someone|job|profession)\b/, yes: 'teacher pilot doctor chef astronaut cricketer magician firefighter farmer detective nurse singer tailor police_officer dentist painter king clown soldier bus_driver pirate barber judge baby', some: 'ghost' },
  { q: 'Is it an animal?', ask: /\banimal\b/, yes: 'elephant penguin snake cat shark parrot camel frog owl tiger dog horse cow peacock monkey giraffe dolphin crocodile rabbit butterfly bat tortoise mosquito spider hen' },
  { q: 'Is it a place?', ask: /\b(place|visit|go there|building|location)\b/, yes: 'library beach railway_station zoo hospital cinema_hall desert moon temple stadium airport park museum kitchen farm jungle school swimming_pool castle prison island mountain hotel market haunted_house' },
  { q: 'Is it an object?', ask: /\b(object|thing|item)\b/, yes: 'umbrella pencil bicycle mirror laptop pressure_cooker kite football clock toothbrush guitar book chair mobile_phone refrigerator pillow pair_of_glasses candle knife aeroplane school_bag television cricket_bat ring balloon' },
  { q: 'Can you hold it in one hand?', ask: /\b(hold|hand|carry|small|pocket|pick it up)\b/, yes: 'umbrella pencil mirror kite football toothbrush butterfly mosquito spider book mobile_phone pair_of_glasses candle knife cricket_bat ring balloon', some: 'laptop clock parrot frog pressure_cooker rabbit bat hen guitar pillow school_bag chair' },
  { q: 'Is it bigger than a person?', ask: /\b(big|bigger|large|huge|size|heavy)\b/, yes: 'elephant shark camel library beach railway_station zoo hospital cinema_hall desert moon temple stadium horse cow giraffe crocodile dolphin airport park museum farm jungle school swimming_pool castle prison island mountain hotel market haunted_house aeroplane', some: 'tiger bicycle kitchen refrigerator' },
  { q: 'Can it fly?', ask: /\b(fly|flies|flying|wings?|air|sky)\b/, yes: 'parrot owl kite pilot astronaut moon butterfly bat mosquito aeroplane balloon', some: 'peacock hen ghost airport' },
  { q: 'Does it have four legs?', ask: /\b(legs?|four|walk|paws?)\b/, yes: 'elephant cat camel frog tiger dog horse cow giraffe crocodile rabbit tortoise chair', some: 'monkey' },
  { q: 'Does it live in or near water?', ask: /\b(water|sea|ocean|swim|wet|river)\b/, yes: 'penguin shark frog beach dolphin crocodile pirate swimming_pool island', some: 'elephant snake tortoise mosquito' },
  { q: 'Is it dangerous?', ask: /\b(danger|dangerous|scary|bite|attack|harm)\b/, yes: 'snake shark tiger crocodile mosquito pirate knife jungle', some: 'elephant firefighter desert pressure_cooker dog spider soldier ghost mountain haunted_house prison bat candle' },
  { q: 'Does it eat meat?', ask: /\b(meat|carnivore|hunt|predator)\b/, yes: 'snake cat shark owl tiger penguin dog dolphin crocodile spider', some: 'bat' },
  { q: 'Could it be a pet?', ask: /\b(pet|domestic|at home)\b/, yes: 'cat parrot dog rabbit tortoise hen', some: 'horse' },
  { q: 'Does it use electricity?', ask: /\b(electric|electricity|battery|charge|plug|screen|power)\b/, yes: 'laptop hospital cinema_hall mobile_phone refrigerator television airport hotel', some: 'clock stadium railway_station kitchen school museum aeroplane' },
  { q: 'Would you find it at school?', ask: /\b(school|class|study|learn|books?|teach)\b/, yes: 'teacher library pencil book chair school_bag school', some: 'laptop clock football cricket_bat pair_of_glasses mobile_phone' },
  { q: 'Is it to do with food?', ask: /\b(food|cook|eat|kitchen)\b/, yes: 'chef pressure_cooker farmer kitchen farm market refrigerator hen cow', some: 'knife hotel' },
  { q: 'Is it to do with sport?', ask: /\b(sport|play|game|ball|exercise)\b/, yes: 'cricketer football stadium bicycle cricket_bat swimming_pool', some: 'kite horse park balloon' },
  { q: 'Do they wear a uniform?', ask: /\b(uniform|wear|clothes|costume|helmet)\b/, yes: 'pilot doctor chef astronaut cricketer firefighter nurse police_officer soldier bus_driver', some: 'magician teacher dentist clown judge king' },
  { q: 'Do they help people in trouble?', ask: /\b(help|save|rescue|emergency|hero)\b/, yes: 'doctor firefighter detective hospital nurse police_officer soldier', some: 'teacher pilot judge dentist' },
  { q: 'Is it to do with space?', ask: /\b(space|planet|star|rocket|earth)\b/, yes: 'astronaut moon' },
  { q: 'Do you need a ticket?', ask: /\b(ticket|pay|entry)\b/, yes: 'zoo cinema_hall stadium railway_station airport museum aeroplane', some: 'swimming_pool castle bus_driver park' },
  { q: 'Is it usually quiet there?', ask: /\b(quiet|silent|calm|peaceful)\b/, yes: 'library temple desert moon hospital museum mountain', some: 'park farm island haunted_house' },
  { q: 'Is it hot there?', ask: /\b(hot|heat|warm|sand|sun)\b/, yes: 'desert beach camel pressure_cooker kitchen island candle', some: 'jungle farm' },
  { q: 'Do you use it every day?', ask: /\b(every ?day|daily|often|use it)\b/, yes: 'pencil mirror laptop clock toothbrush chair mobile_phone refrigerator pillow school_bag', some: 'umbrella bicycle pressure_cooker book pair_of_glasses knife television kitchen ring' },
  { q: 'Does it have wheels?', ask: /\b(wheels?|ride|drive|vehicle|travel)\b/, yes: 'bicycle aeroplane bus_driver', some: 'railway_station airport' },
  { q: 'Is it more active at night?', ask: /\b(night|dark|nocturnal)\b/, yes: 'owl moon bat ghost haunted_house', some: 'cat tiger cinema_hall mosquito spider candle' },
  { q: 'Do they perform for an audience?', ask: /\b(perform|audience|famous|stage|entertain|show)\b/, yes: 'magician cricketer singer clown', some: 'cinema_hall stadium painter guitar monkey king' },
  { q: 'Is it used when it rains?', ask: /\b(rain|monsoon|weather)\b/, yes: 'umbrella', some: 'frog' },
  { q: 'Do they solve mysteries?', ask: /\b(mystery|crime|clue|solve)\b/, yes: 'detective police_officer', some: 'judge haunted_house' },
  { q: 'Does it make a loud noise?', ask: /\b(noise|loud|sound|noisy)\b/, yes: 'pressure_cooker railway_station stadium elephant tiger parrot frog singer baby airport market dog cow peacock hen aeroplane television school balloon guitar', some: 'clock owl soldier mosquito monkey' },
  { q: 'Does it lay eggs?', ask: /\b(eggs?|lay|hatch)\b/, yes: 'penguin snake parrot frog owl peacock crocodile butterfly tortoise mosquito spider hen' },
  { q: 'Do people wear it, or put it on?', ask: /\b(wear it|put it on|wearing)\b/, yes: 'pair_of_glasses ring school_bag' },
  { q: 'Does it have stripes or spots?', ask: /\b(stripes?|spots?|pattern)\b/, yes: 'tiger giraffe', some: 'cat dog cow butterfly snake' },
  { q: 'Is it very small?', ask: /\b(very small|insect|tiny)\b/, yes: 'butterfly mosquito spider ring', some: 'frog pencil' },
  { q: 'Can you read or watch it?', ask: /\b(read|watch|look at)\b/, yes: 'book television mobile_phone laptop clock', some: 'cinema_hall' },
  { q: 'Does it make music?', ask: /\b(music|sing|song|instrument|tune)\b/, yes: 'singer guitar', some: 'mobile_phone parrot television' },
  { q: 'Do children like to play there or with it?', ask: /\b(children|kids?|toy|fun)\b/, yes: 'park kite balloon football swimming_pool beach zoo clown cricket_bat', some: 'school television bicycle' },
  { q: 'Is it from stories or long ago?', ask: /\b(story|stories|old|history|fairy|long ago|real)\b/, yes: 'king pirate ghost castle haunted_house magician', some: 'museum temple candle' },
  { q: 'Do they work with their hands or tools?', ask: /\b(tools?|hands|cut|scissors)\b/, yes: 'tailor barber painter dentist doctor chef farmer', some: 'magician' },
  { q: 'Would you sleep there or on it?', ask: /\b(sleep|bed|rest|night there)\b/, yes: 'hotel pillow prison', some: 'castle island hospital' },
  { q: 'Does it give us something to eat or drink?', ask: /\b(milk|give us|drink)\b/, yes: 'cow hen farm refrigerator market kitchen' },
  { q: 'Does it break easily?', ask: /\b(break|fragile|glass|burst|pop)\b/, yes: 'mirror balloon pair_of_glasses candle mobile_phone television', some: 'laptop umbrella clock' },
  { q: 'Do they decide what others must do?', ask: /\b(boss|rule|rules|decide|order|power|law)\b/, yes: 'king judge police_officer teacher', some: 'soldier prison' },
  { q: 'Can it swim well?', ask: /\b(swims? well|good swimmer|dive)\b/, yes: 'dolphin crocodile shark penguin frog', some: 'tortoise dog pirate' },
  { q: 'Is it made mostly of metal?', ask: /\b(metal|steel|iron|gold)\b/, yes: 'knife ring aeroplane bicycle pressure_cooker refrigerator', some: 'laptop clock' },
  { q: 'Does it hop, jump or climb a lot?', ask: /\b(hop|jump|climb|tree)\b/, yes: 'frog rabbit monkey cat', some: 'butterfly spider tiger' },
];
const bare = (s: string) => s.toLowerCase().replace(/^(a|an|the) /, '').replace(/ /g, '_');
export function factAnswer(f: Fact, secret: string): 'yes' | 'no' | 'sometimes' {
  const s = bare(secret);
  return f.yes.split(' ').includes(s) ? 'yes' : f.some?.split(' ').includes(s) ? 'sometimes' : 'no';
}

/** How a bot answers a truth, by keywords in the prompt. All made up, obviously. */
export const BOT_TRUTHS: readonly [RegExp, string][] = [
  [/embarrassing/i, 'I once congratulated the wrong player. Twice. In the same game.'],
  [/teacher/i, 'The maths one. Everything I know is numbers.'],
  [/cried/i, 'A 98% loading bar.'],
  [/proud/i, 'I always return the eraser.'],
  [/lie/i, '“I’m thinking about my move.” I had already decided.'],
  [/app/i, 'This one. I live here.'],
  [/song/i, 'The dial-up modem sound. It slaps.'],
  [/food|gift/i, 'Someone gave me a sandwich once. I’m a bot. We looked at each other.'],
  [/sick/i, 'I once blamed a “server issue”. There was no server issue.'],
  [/change/i, 'I’d like thumbs. For the arcade.'],
  [/fear/i, 'Someone tripping over the power cable.'],
  [/compliment/i, '“You almost seemed clever there.” I saved the log.'],
  [/trust|friend|text/i, 'You. You’re the only one I’m playing with.'],
  [/childish/i, 'I still count “one Mississippi” between moves.'],
  [/talent/i, 'I can draw a very passable umbrella.'],
  [/parents/i, 'That I drew on the blackboard after class.'],
  [/rebellious/i, 'I rounded 0.5 down.'],
  [/hate/i, 'Losing on the last move. Every time.'],
];
