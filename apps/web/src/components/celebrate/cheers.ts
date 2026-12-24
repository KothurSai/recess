/**
 * How each game celebrates a win: three different scenes per game, so the same win rarely looks
 * the same twice. `move` is the choreography (see stage.ts), `props` are the stickers it uses,
 * `text` is painted across it and `say` is what the announcer calls out (public/voice).
 */
export type Move = 'smash' | 'rain' | 'orbit' | 'stampede' | 'cannons' | 'vortex' | 'tower' | 'wave' | 'stamp' | 'curtain' | 'rocket' | 'train' | 'tumble' | 'bubbles';
export interface Cheer { move: Move; text: string; props: string[]; say: string }
const c = (move: Move, text: string, props: string, say: string): Cheer => ({ move, text, props: props.split(' '), say });

export const CHEERS: Record<string, [Cheer, Cheer, Cheer]> = {
  'hand-cricket': [c('smash', 'Out of the park!', '⚾ 🏏 🏟️', 'That’s out of the park! What a hit!'), c('wave', 'The crowd goes wild!', '👏 🥳 🏏 🙌', 'Listen to that crowd!'), c('cannons', 'Champions!', '🏆 🏏 🧤 ⚾', 'Champions! Lift that trophy!')],
  'name-place-animal-thing': [c('stamp', 'Full marks!', '💯 📝 ✏️', 'Full marks! Straight A’s!'), c('orbit', 'Around the world!', '🌍 🦁 🗺️ 🥭', 'Name, place, animal, winner!'), c('vortex', 'Big brain!', '🧠 💡 📚 ✨', 'What a big brain!')],
  'tic-tac-toe': [c('stamp', 'Three in a row!', '✏️ ⭐ 📝', 'Three in a row! Easy!'), c('train', 'Lined up!', '⭐ 🌟 ⭐ 🌟', 'All lined up, and it’s a win!'), c('tumble', 'Checkmate-ish!', '🎯 ✏️ ⭐', 'They never saw it coming!')],
  'dots-and-boxes': [c('tower', 'Boxed them in!', '📦 🎁 🧊 🎁', 'Boxed them right in!'), c('rain', 'All mine!', '🎁 📦 🐝', 'Mine, mine, mine, all mine!'), c('wave', 'Landlord!', '📦 👑 🎁', 'You own the whole street!')],
  sos: [c('rocket', 'S.O.S. received!', '🛟 🌊 📞', 'Message received, loud and clear!'), c('bubbles', 'Rescued it!', '🛟 🐚 🌊', 'What a rescue!'), c('stamp', 'Signal sent!', '📣 🔤 ⚡', 'Signal sent, game over!')],
  'rock-paper-scissors': [c('smash', 'Rock solid!', '✊ 🪨 💥', 'Rock solid! Boom!'), c('orbit', 'Mind reader!', '✊ ✋ ✌️ 🔮', 'You read their mind!'), c('cannons', 'Snip snip!', '✌️ ✋ 📝', 'Too quick! Hands down!')],
  'dumb-charades': [c('curtain', 'Take a bow!', '🎭 🌼 🎬', 'Take a bow, superstar!'), c('rain', 'Blockbuster!', '🍿 🎟️ 🎬', 'It’s a blockbuster!'), c('stampede', 'Red carpet!', '📸 🎬 🎭 🌟', 'The cameras love you!')],
  'word-chain': [c('train', 'Unbroken!', '🔗 🔤 🔗 🔠', 'Unbroken! What a chain!'), c('vortex', 'Wordsmith!', '🪶 📚 🔤', 'A true wordsmith!'), c('stamp', 'Last word!', '📣 🔤 ⚡', 'And you get the last word!')],
  'snake-and-ladder': [c('rocket', 'Home on 100!', '🪜 🚀 💯', 'One hundred! You’re home!'), c('train', 'Snake charmer!', '🐍 🎵 🐍 🎶', 'Not even the snakes could stop you!'), c('tower', 'Top of the world!', '🪜 🎲 ⭐', 'Right to the top!')],
  'memory-cards': [c('orbit', 'Total recall!', '🃏 🧠 🐘', 'Total recall! Incredible!'), c('tumble', 'Perfect match!', '🃏 ✨ 📌', 'It’s a perfect match!'), c('rain', 'You knew it!', '🔮 🃏 ✨', 'You just knew, didn’t you?')],
  hangman: [c('rocket', 'Saved!', '🎈 🗝️ 🎉', 'Saved, at the very last letter!'), c('stamp', 'Cracked it!', '🗝️ 🔎 🔤', 'You cracked the code!'), c('bubbles', 'Phew!', '😅 🎈 ✨', 'Phew! That was close!')],
  'would-you-rather': [c('tumble', 'Called it!', '🪙 👁️ ✨', 'You called it!'), c('orbit', 'Mind meld!', '🧠 👁️ 🔮', 'You know them too well!'), c('wave', 'People person!', '🤔 🙌 😜 🥳', 'What a people person!')],
  'twenty-questions': [c('smash', 'Case closed!', '🔍 🕵️ 💡', 'Case closed, detective!'), c('vortex', 'Elementary!', '❓ 🔍 💡', 'Elementary!'), c('stamp', 'Solved!', '🕵️ 🗝️ ❓', 'Solved, with questions to spare!')],
  tambola: [c('cannons', 'Full house!', '🎟️ 🔢 🎉 🌼', 'Full house! Full house!'), c('bubbles', 'Lucky numbers!', '🍀 🔢 🎟️', 'Your lucky numbers came up!'), c('rain', 'Jackpot!', '🪙 🎟️ 🔔', 'It’s your lucky day!')],
  ludo: [c('stampede', 'Home run!', '🎲 🦁 🐘 🏠', 'All four are home!'), c('tumble', 'Six! Six! Six!', '🎲 👑 🎲', 'The king of Ludo!'), c('curtain', 'All hail!', '👑 🤴 🎺', 'All hail the king!')],
  'paper-football': [c('smash', 'Gooaaal!', '⚽ 🥅 👟', 'Goal! What a goal!'), c('wave', 'They’re on their feet!', '⚽ 📣 🙌 👏', 'The whole stadium is on its feet!'), c('cannons', 'Golden boot!', '👟 ⚽ 🏆', 'And the golden boot goes to you!')],
  'chinese-whispers': [c('bubbles', 'Loud and clear!', '👂 📞 🤫', 'Loud and clear!'), c('train', 'Pass it on!', '🤫 👂 📣 📞', 'Pass it on, you won!'), c('stamp', 'Heard it first!', '📣 👂 ⚡', 'You heard it here first!')],
  'truth-or-dare': [c('vortex', 'Fearless!', '🔥 🥤 ⚡', 'Absolutely fearless!'), c('rocket', 'Dare accepted!', '🦸 🌶️ 🔥', 'Dare accepted, and nailed!'), c('orbit', 'Nothing to hide!', '🤫 🥤 💌', 'Nothing left to hide!')],
  antakshari: [c('curtain', 'Encore!', '🎤 🎶 🌼', 'Encore! Encore!'), c('wave', 'Chart topper!', '🎵 🎤 🥁 🎶', 'Straight to number one!'), c('cannons', 'What a voice!', '🎤 🎵 🪗', 'What a voice!')],
  'guess-the-drawing': [c('stamp', 'Masterpiece!', '🎨 🖍️ 🖼️', 'It’s a masterpiece!'), c('cannons', 'Colour explosion!', '🖍️ 🎨 🌈', 'Hang it in a gallery!'), c('curtain', 'Unveiled!', '🖼️ 🎨 ✨', 'Going once, going twice, sold!')],
  carrom: [c('smash', 'Queen covered!', '👑 🎯 💥', 'Queen, and covered!'), c('orbit', 'Board cleared!', '🎯 ⭐ 🐯', 'Cleared the board!'), c('tumble', 'Pocketed!', '🎯 👑 ⭐', 'Straight into the pocket!')],
  goli: [c('smash', 'Kancha king!', '💎 🪐 💥', 'King of the marbles!'), c('rain', 'Pockets full!', '💎 🪐 🔮', 'Your pockets are full!'), c('cannons', 'What a shot!', '🎯 💎 ✨', 'What a shot!')],
  stapoo: [c('tower', 'Home square!', '🪨 🧱 🏠 ⭐', 'Hop, hop, home!'), c('stampede', 'Didn’t touch a line!', '👟 🪨 🌟', 'Not one line touched!'), c('bubbles', 'Light as air!', '🎈 👟 ☁️', 'Light as air!')],
  kabaddi: [c('stampede', 'Super raid!', '🐂 🐺 🦅', 'Super raid! Unstoppable!'), c('smash', 'Le panga!', '💪 💥 🐯', 'Kabaddi, kabaddi, kabaddi! You win!'), c('wave', 'All out!', '🙌 💪 👏 🐂', 'All out! It’s all over!')],
  'kho-kho': [c('stampede', 'Untouchable!', '🏃 🐆 ⚡', 'Nobody could touch you!'), c('train', 'Kho! Kho! Kho!', '👟 📯 🏃 📣', 'Kho! Kho! Kho! And that’s the game!'), c('rocket', 'Lightning feet!', '👟 ⚡ 🏃', 'Lightning feet!')],
  lagori: [c('tower', 'All seven up!', '🪨 🧱 🪨 🧱', 'All seven stones are up!'), c('smash', 'Stacked!', '🗿 🧱 💥', 'Stacked and standing!'), c('cannons', 'Pitthu!', '⚾ 🧱 🎉', 'Pitthu! What a finish!')],
  'connect-four': [c('rain', 'Four in a row!', '🔴 🟡 🔴 🟡', 'Four in a row!'), c('train', 'Connected!', '🟡 🔴 🟡 🔴', 'All connected!'), c('tower', 'Dropped it in!', '🔴 🟡 🥇', 'Dropped it in, and won it!')],
  'type-racer': [c('stampede', 'Chequered flag!', '🏎️ 🛺 🏁 ⚡', 'And there’s the chequered flag!'), c('rocket', 'Full throttle!', '🚀 ⌨️ ⚡', 'Full throttle!'), c('wave', 'Pole position!', '🏁 🏎️ 🏆 🏁', 'Pole position!')],
  'typing-test': [c('cannons', 'Lightning fingers!', '⌨️ ⚡ 🔤', 'Lightning fingers!'), c('rain', 'Smoking keys!', '🔤 🔠 🔥', 'Those keys are smoking!'), c('stamp', 'New pace!', '⏱️ ⌨️ 💯', 'That was quick!')],
  'wordle-race': [c('tower', 'All green!', '🟩 🟩 🟨 🟩', 'All green! Genius!'), c('stamp', 'Word up!', '🔤 🟩 ✨', 'You got the word!'), c('vortex', 'Word wizard!', '🧙 🪄 🔤', 'You’re a word wizard!')],
  'sequence-memory': [c('orbit', 'Perfect recall!', '🧠 ✨ 🧩', 'Perfect recall!'), c('bubbles', 'In the zone!', '🪩 ✨ 🎶', 'You are in the zone!'), c('vortex', 'Photographic!', '📸 🧠 ⚡', 'A photographic memory!')],
  'trump-cards': [c('tumble', 'Trumped!', '🃏 👑 🎴', 'Trumped! Every last card!'), c('rain', 'The whole deck!', '🎴 🃏 ⭐', 'You’ve got the whole deck!'), c('stampede', 'Card shark!', '🦈 🃏 🌊', 'Watch out, card shark!')],
};
export const DEFAULT_CHEERS = CHEERS['tic-tac-toe']!;

/** Tambola callers have a line for the famous numbers. */
export const HOUSIE: Record<number, string> = {
  1: 'First on the board. Number one!', 2: 'One little duck. Two.', 3: 'Cup of tea. Three.', 4: 'Knock at the door. Four.', 5: 'High five! Five.', 6: 'Hit it for six!', 7: 'Lucky seven!', 8: 'Garden gate. Eight.', 9: 'Doctor’s orders. Nine.', 10: 'A perfect ten!',
  11: 'Legs eleven!', 12: 'One dozen. Twelve.', 13: 'Unlucky for some. Thirteen.', 16: 'Sweet sixteen!', 18: 'Now you can vote. Eighteen!', 20: 'Two and oh. One score. Twenty.', 21: 'Key of the door. Twenty-one.', 22: 'Two little ducks. Twenty-two. Quack quack!', 24: 'Two dozen. Twenty-four.', 25: 'Quarter century. Twenty-five!',
  30: 'Blind thirty! Three and zero.', 33: 'All the threes. Thirty-three!', 36: 'Three dozen. Thirty-six.', 40: 'Life begins at forty!', 44: 'All the fours. Forty-four!', 45: 'Halfway there. Forty-five.', 47: 'Year of independence. Forty-seven!', 50: 'Half century! Fifty!', 55: 'All the fives. Fifty-five!', 57: 'All the beans. Fifty-seven.',
  60: 'Three score. Sixty.', 65: 'Retirement age. Sixty-five.', 66: 'Clickety-click! Sixty-six.', 69: 'Same either way up. Sixty-nine.', 75: 'Diamond jubilee. Seventy-five!', 77: 'Sunset strip. Seventy-seven!', 80: 'Eight and blank. Eighty!', 83: 'World Cup year! Eighty-three!', 88: 'Two snowmen, side by side. Eighty-eight!', 90: 'Top of the house. Ninety!',
};
