/**
 * Game gear: three items per game. `look` is "emblem|accent colour|pattern".
 *  - The emblem goes on the player's piece (or beside their name) for everyone in the room.
 *  - The accent and pattern dress the table around the board on the owner's own screen.
 * Third row = the mastery item: never for sale, unlocked at Captain.
 */
type Row = [name: string, look: string, price: number, what: string];
export const GEAR_RAW: Record<string, [Row, Row, Row]> = {
  'hand-cricket': [['Gully Gloves', '🧤|#2e9a68|stripes', 160, 'Batting gloves on every throw'], ['Stadium Lights', '🏟️|#4f7cff|rays', 380, 'Play under the floodlights'], ['Captain’s Bat', '🏏|#c99a2e|rays', 0, 'The bat with your name on it']],
  'name-place-animal-thing': [['Gel Pen Set', '🖊️|#8c6cf0|ruled', 100, 'Answers look smarter in purple'], ['World Atlas', '🗺️|#2e9a68|grid', 340, 'For the “Place” column'], ['Dictionary Brain', '🧠|#c99a2e|dots', 0, 'You’ve filled a lot of sheets']],
  'tic-tac-toe': [['Sweet Shop', '🍬|#e86aa6|dots', 120, 'Mark your squares with sweets'], ['Paper Planes', '✈️|#4f7cff|stripes', 300, 'Land one in every square'], ['Golden Star', '⭐|#c99a2e|rays', 0, 'Three stars in a row']],
  'dots-and-boxes': [['Gift Wrap', '🎁|#ef6461|stripes', 100, 'Every box you close is a present'], ['Honeycomb', '🐝|#e0a21a|honey', 340, 'Busy, busy'], ['Royal Seal', '👑|#c99a2e|rays', 0, 'Stamp your crown on each box']],
  sos: [['Message in a Bottle', '🍾|#2e9a68|waves', 100, 'Signed on every SOS'], ['Lighthouse', '🗼|#ef6461|rays', 340, 'Spot the line first'], ['Rescue Captain', '🛟|#c99a2e|waves', 0, 'Nobody answers more calls']],
  'rock-paper-scissors': [['Friendship Bands', '📿|#8c6cf0|stripes', 120, 'On your throwing wrist'], ['Thunder Fist', '⚡|#e0a21a|rays', 320, 'Every throw crackles'], ['Master Glove', '🥊|#c99a2e|rays', 0, 'You read minds']],
  'dumb-charades': [['Clapperboard', '🎬|#ef6461|stripes', 160, 'Scene one, take one'], ['Velvet Curtain', '🎭|#8c6cf0|curtain', 380, 'A proper stage'], ['Golden Mask', '🏆|#c99a2e|curtain', 0, 'And the award goes to…']],
  'word-chain': [['Alphabet Beads', '🔤|#4f7cff|dots', 100, 'Threaded letter by letter'], ['Chain Links', '🔗|#5b6477|chain', 320, 'Never break it'], ['Wordsmith', '🪶|#c99a2e|ruled', 0, 'A quill for quick thinkers']],
  'snake-and-ladder': [['Mongoose', '🦦|#7d5a3c|dots', 160, 'Snakes don’t like this token'], ['Rocket Boots', '🚀|#ef6461|rays', 380, 'Ladders? Optional.'], ['Snake Charmer', '🐍|#c99a2e|waves', 0, 'You two have an understanding']],
  'memory-cards': [['Sticky Notes', '📌|#e0a21a|grid', 100, 'Pinned on every pair you find'], ['Crystal Ball', '🔮|#8c6cf0|stars', 340, 'You just knew'], ['Elephant Never Forgets', '🐘|#c99a2e|dots', 0, 'Remembers every card']],
  hangman: [['Chalk Art', '🖍️|#ef6461|dots', 100, 'Colourful last chances'], ['Spy Glass', '🔎|#4f7cff|grid', 320, 'Look closer'], ['Code Breaker', '🗝️|#c99a2e|grid', 0, 'No word is safe']],
  'would-you-rather': [['Heads or Tails', '🪙|#e0a21a|dots', 120, 'When you can’t decide'], ['Fork in the Road', '🛤️|#2e9a68|stripes', 300, 'This way or that'], ['Mind Reader', '👁️|#c99a2e|stars', 0, 'You know what they’ll say']],
  'twenty-questions': [['Detective Hat', '🕵️|#7d5a3c|grid', 160, 'Elementary'], ['Big Question', '❔|#8c6cf0|dots', 320, 'Ask away'], ['Oracle', '🦉|#c99a2e|stars', 0, 'Solves it by question six']],
  tambola: [['Marigold Dauber', '🌼|#e0a21a|dots', 160, 'Mark numbers with marigolds'], ['Lucky Horseshoe', '🧲|#ef6461|stars', 360, 'It can’t hurt'], ['Full House Bell', '🔔|#c99a2e|rays', 0, 'Rings on every number']],
  ludo: [['Lion Token', '🦁|#f2894a|rays', 200, 'A pride of four'], ['Royal Elephants', '🐘|#8c6cf0|rangoli', 420, 'They always get home'], ['Maharaja', '🤴|#c99a2e|rangoli', 0, 'Ludo’s oldest title']],
  'paper-football': [['Match Ball', '⚽|#2e9a68|grid', 100, 'A real ball for a paper pitch'], ['Fireball', '🔥|#ef6461|rays', 340, 'Leaves scorch marks'], ['Golden Boot', '👟|#c99a2e|grid', 0, 'Top scorer']],
  'chinese-whispers': [['Tin Can Phone', '🥫|#ef6461|stripes', 100, 'With real string'], ['Megaphone', '📣|#4f7cff|rays', 320, 'So much for whispering'], ['Golden Ear', '👂|#c99a2e|waves', 0, 'Heard it right the first time']],
  'truth-or-dare': [['Fizzy Bottle', '🥤|#ef6461|dots', 100, 'Spin it carefully'], ['Lava Lamp', '🌋|#8c6cf0|waves', 340, 'Sleepover lighting'], ['Fearless', '🦸|#c99a2e|rays', 0, 'Always picks dare']],
  antakshari: [['Retro Mic', '🎤|#ef6461|rays', 160, 'Is this thing on?'], ['Harmonium', '🪗|#8c6cf0|waves', 360, 'Full band behind you'], ['Playback Legend', '🎼|#c99a2e|waves', 0, 'Never forgets a mukhda']],
  'guess-the-drawing': [['Crayon Box', '🖍️|#f2894a|stripes', 160, 'Sixty-four colours of confidence'], ['Gallery Wall', '🖼️|#8c6cf0|grid', 380, 'Hang it up'], ['Master’s Palette', '🎨|#c99a2e|dots', 0, 'They always guess yours']],
  carrom: [['Mother of Pearl', '🐚|#4f7cff|waves', 200, 'A striker that shimmers'], ['Tiger Striker', '🐯|#f2894a|stripes', 420, 'Hits hard'], ['Queen’s Guard', '👑|#c99a2e|rangoli', 0, 'The queen trusts you']],
  goli: [['Cat’s Eye', '🐱|#2e9a68|dots', 100, 'The marble everyone wanted'], ['Galaxy Shooter', '🪐|#8c6cf0|stars', 380, 'Out of this ring'], ['King Marble', '💎|#c99a2e|rays', 0, 'Won fair and square']],
  stapoo: [['Lucky Pebble', '🪨|#7d5a3c|dots', 120, 'Found near the gate'], ['Bouncy Ball', '🏐|#e86aa6|stripes', 300, 'Lands where it likes'], ['Hopping Star', '🌟|#c99a2e|stars', 0, 'Never touches a line']],
  kabaddi: [['Raider Paint', '🐺|#5b6477|stripes', 180, 'Look fierce, run fast'], ['Bull Charge', '🐂|#ef6461|rays', 400, 'Good luck holding on'], ['Super Raider', '🦅|#c99a2e|rays', 0, 'In, touch, gone']],
  'kho-kho': [['Swift Shoes', '👟|#2e9a68|stripes', 160, 'Grip on the turns'], ['Cheetah', '🐆|#e0a21a|dots', 400, 'Nobody outruns it'], ['Kho Captain', '📯|#c99a2e|rays', 0, 'They hear you across the field']],
  lagori: [['Stone Stacker', '🧱|#ef6461|bricks', 160, 'Built different'], ['Dodge Master', '🥷|#5b6477|stripes', 400, 'The ball never lands'], ['Seventh Stone', '🗿|#c99a2e|bricks', 0, 'You always place the last one']],
  'connect-four': [['Smiley Discs', '😄|#4f7cff|dots', 100, 'Four happy faces'], ['Pizza Party', '🍕|#ef6461|dots', 340, 'Four slices in a row'], ['Gold Medals', '🥇|#c99a2e|rays', 0, 'Drop another win']],
  'type-racer': [['Auto Rickshaw', '🛺|#e0a21a|road', 160, 'Knows every shortcut'], ['Rocket', '🚀|#8c6cf0|stars', 420, 'Overtakes on the straight'], ['Grand Prix', '🏎️|#c99a2e|road', 0, 'Pole position']],
  'typing-test': [['Typewriter', '📠|#7d5a3c|ruled', 100, 'Clack, clack, ding'], ['Neon Keys', '⌨️|#2bb7c9|grid', 340, 'Glow while you go'], ['Lightning Fingers', '⚡|#c99a2e|rays', 0, 'Faster than autocorrect']],
  'wordle-race': [['Leaf Tiles', '🍃|#2e9a68|grid', 100, 'Green suits you'], ['Night Owl', '🌙|#4f7cff|stars', 340, 'One more word before bed'], ['Word Wizard', '🧙|#c99a2e|stars', 0, 'Gets it in three']],
  'sequence-memory': [['Fireflies', '✨|#e0a21a|stars', 100, 'Tiles that twinkle'], ['Disco Floor', '🪩|#e86aa6|grid', 360, 'Remember the moves'], ['Perfect Recall', '🧩|#c99a2e|grid', 0, 'Every light, every time']],
  'trump-cards': [['Rubber Band', '🎴|#ef6461|stripes', 100, 'Keeps the good ones together'], ['Card Shark', '🦈|#4f7cff|waves', 360, 'Smells a weak number'], ['Full Deck', '👑|#c99a2e|rays', 0, 'You’ve played every card']],
};
