/**
 * Truth or Dare prompts, one per line. All written for RECESS.
 *
 * Truths ask for stories, small confessions and school memories, and get a little more personal from “mild” to
 * “bold”: people open up when it happens step by step and everyone takes a turn. Nothing about bodies, money,
 * family troubles or anything that could really hurt someone. Dares can be done from a chair or on a call, need no
 * props beyond what's lying around, and make the whole table laugh with the player, not at them.
 */
const lines = (text: string) => text.trim().split('\n').map((l) => l.trim());

export const TRUTH_OR_DARE_PACKS: Record<'mild' | 'spicy', { label: string; truths: readonly string[]; dares: readonly string[] }> = {
  mild: {
    label: 'Mild (friends)',
    truths: lines(`
What was your most embarrassing moment in school?
Who was your favourite teacher and why?
What is the silliest thing you have ever cried about?
What is a habit you are secretly proud of?
What is the last lie you told?
Which app do you spend the most time on?
What is your guilty-pleasure song?
What is the weirdest food combination you enjoy?
Have you ever pretended to be sick to skip something?
What is one thing you would change about yourself?
What is your most irrational fear?
What is the best compliment you have ever received?
What nickname did you have at school, and who gave it to you?
What was the first thing you wanted to be when you grew up?
Which cartoon did you never miss?
What did you use to believe as a child that turned out to be completely wrong?
What is the worst haircut you have ever had?
Which subject did you pretend to understand?
What is the funniest excuse you gave for not doing homework?
What is the most useless thing you have ever bought?
Which movie have you watched more times than you’d admit?
What is a smell that takes you straight back to childhood?
What was in your tiffin that everyone wanted?
What is the longest you have gone without a bath?
What do you do when nobody is watching?
Which household chore do you always try to escape?
What is a word you always spell wrong?
What is the strangest dream you still remember?
Who in this game would survive longest on a deserted island?
Who here would you call if you were locked out at 2 am?
What is the best prank you have ever been part of?
What is the best thing that happened to you this month?
What is a small thing that instantly makes your day better?
What game were you unbeatable at as a child?
What is the most childish thing you still own?
Which celebrity would you want as a neighbour?
What is something everyone loves that you just don’t get?
What did you once break and never confess to?
What is the worst present you have ever given someone?
What is the first thing you do when you wake up?
What would your autobiography be called?
What is something you are weirdly good at?
What is something you are surprisingly bad at?
Which song do you know every word of?
What is the last thing you searched for on your phone?
What is the oldest thing in your bag right now?
What was your first phone, and what did you love about it?
Have you ever waved at someone who wasn’t waving at you? What did you do next?
Have you ever called a teacher “mummy” or “papa” by mistake?
What did you get punished for that wasn’t your fault?
What is the best advice your grandparents gave you?
Which school trip do you remember most, and why?
What is one rule from home you still follow?
What would you do with a completely free day and no phone?
What is a trend you followed and now regret?
Which fictional character is most like you?
What is the longest queue you have ever stood in, and was it worth it?
What is something you were scared to try and ended up loving?
Who was your best friend when you were seven?
What is a joke only your family finds funny?
What is the most trouble you ever got into at school?
What are you always late for?
What is one thing you can’t leave home without?
What would your friends say is your catchphrase?
What was the last thing that made you laugh until it hurt?
Have you ever eaten something off the floor? What was it?
What is the most random thing you have ever collected?
Which festival is your favourite, and what do you love about it?
What is one thing you are looking forward to?
What is the kindest thing a stranger has done for you?
What is a skill you wish you had learnt as a child?
What was your most confident wrong answer in class?
Which person in this game do you think would make the best teacher?
Which emoji do you overuse?
If you had to eat one meal for a week, what would it be?
What is the last photo you took?
What is the most lost you have ever been?
What is something you do differently from everyone else?
What did your handwriting get you in trouble for?
What is the funniest thing you have overheard?
Which song would play when you walk into a room?
What is one thing on your list to do before you’re old?
Which toy did you want badly and never get?
When did you last laugh at the wrong moment?
What is your most used excuse for not picking up the phone?
What is a tiny thing that annoys you more than it should?
What would you name a boat?
Which of your habits would make you a terrible roommate?
What is the bravest thing you did as a child?
What is the best meal you have ever eaten, and where?
What is a talent someone in this game has that you’re jealous of?
What have you been meaning to do for more than a year?
Which day of your life would you happily live again?
What was your favourite game at recess?
What would you do if you were principal for a day?
What is the most dramatic thing you have done over something tiny?
What is the worst advice you ever followed?
What do people always get wrong about you at first?
Which friend here has changed the most since you met?
What is one thing you’d tell your ten-year-old self?
`),
    dares: lines(`
Talk in a robot voice until your next turn.
Do your best impression of a teacher everyone knows.
Send a 👋 to the third person in your recent chats.
Do 10 jumping jacks on camera.
Sing the chorus of any song in a funny accent.
Speak only in questions until your next turn.
Share the last photo in your gallery (if you’re comfortable).
Do a dramatic movie-trailer voice describing your day.
Balance a spoon on your nose for 10 seconds.
Write a two-line poem about the player to your left.
Make up a new handshake and teach it to someone.
Act like a cricket commentator for the next minute.
Give a 30-second weather report for the room you’re in.
Say the alphabet backwards as far as you can in 30 seconds.
Sell us the object nearest to you as if it were priceless.
Do your best animal sound and let everyone guess the animal.
Hum a tune until someone guesses it.
Say “I love homework” in five different moods.
Describe your last meal like a fancy restaurant menu.
Pretend you’re a news reader and report on this game.
Talk without using the letter “s” until your next turn.
Do an impression of a pressure cooker, whistle included.
Invent a new festival and explain how it’s celebrated.
Give everyone in the game a superhero name.
Draw a cat with your eyes closed and show it.
Do the slowest slow-motion run you can.
Tell a story in exactly five words.
Say a tongue twister three times fast.
Speak like a pirate until your next turn.
Find something blue near you in ten seconds and show or describe it.
Make up a jingle for your favourite snack.
Act out waking up late for an exam.
Explain cricket to an alien in 30 seconds.
Do your best evil laugh.
Compliment every player in one breath.
Pretend to be a school bus conductor calling out stops.
Be a statue until someone makes you laugh or a minute passes.
Name ten vegetables in fifteen seconds.
Read any message on your screen in a dramatic voice.
Do an impression of a cartoon character until someone guesses.
Make up a rhyme with your own name.
Speak in a whisper until your next turn.
Give a thank-you speech for an award you just invented.
Act like you’re walking on hot sand.
Do a one-person tug of war.
Tell us the plot of a famous film, but get it completely wrong.
Clap out the rhythm of a song until someone gets it.
Pretend your hand is a phone and argue with a taxi driver.
Say something nice about yourself with a straight face.
Do your best impression of someone’s ringtone.
Make up a new rule for this game. It lasts one round.
Name a film for every letter of your name.
Act like a tour guide showing us your room.
Pretend you’re a very tired satnav giving directions to the kitchen.
Do ten seconds of your best classical dance.
Sing “Happy Birthday” to an object.
Describe the player who went before you using only film titles.
Hold your breath and make a face for ten seconds.
Talk like an old film hero until your next turn.
Do a dramatic reading of a shopping list.
Say every sentence twice until your next turn. Until your next turn.
Pretend to be a fortune teller and tell one player’s future.
Make the sound of rain, then thunder, then a scared cat.
Do an impression of a tired laptop on 1% battery.
Explain your last WhatsApp sticker.
Give a motivational speech to a pencil.
Count to twenty, replacing every multiple of three with “jalebi”.
Pretend you are stuck inside a glass box.
Tell us a fun fact. If it’s false, somebody has to catch you.
Sing any line of a song as if it were an opera.
Pretend to be a shopkeeper who never has what people want.
Make up a silly proverb and explain its deep meaning.
Do your best impression of a baby trying a lemon.
Bow to every player like a karate master.
Invent a sport using only a pillow.
Act out your morning routine in ten seconds.
Speak as if you’re underwater until your next turn.
Name five things in your room that start with the same letter.
Do an impression of an auntie at a wedding.
Pretend you’re on a cooking show making a glass of water.
Do an advertisement for this website.
Give a dramatic farewell as if you were leaving for the moon.
Act like a cat that has just seen a cucumber.
Say the name of every player backwards.
Make up a secret code word and use it three times before your next turn.
Do your best impression of a train arriving at a station.
Tell a ghost story in three sentences.
Do a victory dance for a game you haven’t won.
Act like your chair has suddenly become very hot.
Speak like a robot that is learning to be polite.
Make up a horoscope for the player to your right.
Hum with your mouth closed until everyone is looking at you.
Pretend to be an invisible person trying to get noticed.
Give your best “I’m not angry, just disappointed” speech.
Do an impression of the canteen at lunch break.
Clap every time anyone says your name until your next turn.
Pretend you’re a referee and give someone a yellow card with a reason.
Act out a proverb until someone guesses it.
Speak in the style of a cricket umpire until your next turn.
End every sentence with “your honour” until your next turn.
`),
  },
  spicy: {
    label: 'Bold (close friends)',
    truths: lines(`
Who in this room would you trust with your phone unlocked?
What is the most childish thing you still do?
What is a secret talent nobody here knows about?
What is something you have never told your parents?
Which friend do you text the most?
What is the most rebellious thing you have done?
What is the worst gift you have ever received?
What is something you pretend to like but actually hate?
Who was your first crush, and did they ever find out?
What is the most desperate thing you have done to get someone’s attention?
What is the longest you have spent typing one message?
Whose profile did you last look at for too long?
Have you ever liked a very old photo by accident? What happened?
What is the cringiest thing you have ever posted?
Which message do you regret sending?
Have you ever read a chat that wasn’t meant for you?
What is something you said behind someone’s back that you’d now take back?
Who here would you swap lives with for a day?
Who here is most likely to become famous, and for what?
Who here gives the best advice, and who gives the worst?
What is the first impression you had of the person to your left?
What is one thing you admire about the player you know least?
When did you last feel really proud of yourself?
What is something you’re still a little embarrassed about?
What is a compliment you have never forgotten?
What is a promise you broke and still think about?
When were you last jealous, and of what?
What is the biggest risk you have ever taken?
What is a rumour about you that wasn’t true?
What is a rumour about you that was true?
What would you do if you knew you couldn’t fail?
Which friendship do you miss?
What did you do the last time you were heartbroken?
What is your biggest red flag?
What is your biggest green flag?
What is the most embarrassing song on your playlist right now?
Have you ever blamed someone else for something you did?
What is the pettiest reason you stopped talking to someone?
What is the worst date or hangout you have ever been on?
What is something you have only told one person?
Which decision would you make differently today?
What is the nicest thing someone in this game has done for you?
What is the most trouble you talked your way out of?
What is a lie you told that got out of hand?
What are you most afraid people will find out you’re bad at?
Who do you secretly compete with?
What is one thing you want to say to someone but haven’t?
When did you last cry, and what was it about?
What is the strangest thing you find attractive in a person?
Would you rather be right or be liked? When did you last have to choose?
What is something you did only because your friends did?
Have you ever ghosted someone? Why?
Have you ever been ghosted? How long until you noticed?
What is the most money you have wasted on something silly?
What is your most controversial opinion about food?
What is your most controversial opinion about films?
What is the bravest thing you have ever said to someone?
Whose opinion of you matters the most?
What is the worst thing you did as a sibling or cousin?
What part of growing up surprised you the most?
Which of your friends would you call first with good news?
Which of your friends would you call first with bad news?
What do you overthink the most?
What is something you gave up too early?
What do you wish people asked you more often?
What is the most awkward silence you have ever been part of?
Have you ever had a crush on a friend’s friend?
What is the cheesiest line you have used, or heard?
What is the most embarrassing thing in your room?
What is the last thing you hid from someone?
What is one thing you’d delete from the internet?
If your friends made a film about you, what would the villain be?
What have you done that you’d never let your younger sibling do?
What is one thing you like about yourself that nobody mentions?
What is the most dramatic exit you have ever made?
When did you last pretend to be busy?
Who here would you want on your team in a zombie attack? Who would you leave behind?
What would your ex-best friend say about you?
What is a habit of someone here that secretly annoys you, just a little?
Which player here do you think has the biggest secret?
What is the most spontaneous thing you have ever done?
What is something you’ve forgiven but not forgotten?
What did you learn the hard way?
What is a question you’re glad nobody has asked yet?
What is your worst habit in an argument?
How do you act when you like someone?
What is the longest you have kept a grudge, and over what?
What is one thing you’d never do again, even for a lot of money?
What is a moment you wish you had on video?
What is the best thing about being your friend?
What is the hardest thing about being your friend?
Who was the last person you thought about before sleeping?
What do you miss most about being a child?
What is something you almost did, and still wonder about?
What is one thing you would like to be better at with people?
Which of your own jokes are you proudest of?
What is the kindest lie you have ever told?
What is the harshest truth someone told you that turned out useful?
What are you hoping will happen next year?
What is one thing you’d like the people here to know about you?
`),
    dares: lines(`
Let the group pick your profile picture for one hour.
Call a friend and sing “Happy Birthday” even if it isn’t their birthday.
Read your last sent message aloud.
Let someone in the room post a status for you (keep it kind).
Speak in rhymes until your next turn.
Do your best dance move for 15 seconds.
Tell the group a joke. If nobody laughs, do another dare.
Imitate another player until someone guesses who.
Send “I have big news” to a friend and explain nothing for five minutes.
Text someone you haven’t spoken to in a year and say hello.
Show the last sticker you sent and explain the situation.
Let the group choose one word you must use in your next text.
Talk about yourself in the third person until your next turn.
Give an honest review of each player, one line each.
Do your most dramatic film death scene.
Sing the last song you listened to, with full feeling.
Propose to an object in the room.
Send a voice note of you singing to a friend.
Show your screen time and accept the reactions.
Tell us your most used emoji and act it out.
Do a catwalk and strike three poses.
Read the third-last message in your family group in a news reader’s voice.
Let another player write your next chat message in this room.
Do an impression of yourself when you’re angry.
Say something you like about every person here without repeating a word.
Recreate the last selfie you took, live.
Tell your most embarrassing story in under 30 seconds.
Speak only in film dialogues until your next turn.
Text a friend “we need to talk” and follow it with a food question.
Freestyle rap about the last thing you ate.
Do an impression of your first crush talking to you.
Send a compliment to the fifth person in your chat list.
Let the group rename you in this conversation until your next turn.
Do a dramatic breakup scene with your phone.
Describe your perfect day out in the voice of a film villain.
Act out the last argument you had, playing both sides.
Tell us three things about you. One must be a lie, and we guess which.
Stare at the camera without smiling for 30 seconds while others try to break you.
Sing your answer to any question until your next turn.
Give a wedding toast for two players in this game.
Do your best impression of a parent on a video call.
Say yes to everything until your next turn (as long as it’s kind and safe).
Talk like you’re live-streaming until your next turn.
Show the oldest photo on your phone that you’re happy to share.
Explain your last online purchase as if you were in court.
Let the group ask you three quick yes-or-no questions.
Send a friend a picture of a potato with no explanation.
Do a dance to a ringtone.
Do your best “walking past my crush” walk.
Tell us the plot of your life as a two-line film blurb.
Type your next chat message with your elbow.
Say the most romantic line you know to a pillow.
Speak in a deep, mysterious voice until your next turn.
Tell the group what you’d do with a day as each of them.
Pretend to be a contestant explaining why you shouldn’t be voted out.
Do a 20-second roast of yourself.
Give a dramatic reading of your last search.
Hold a pose picked by the group until your next turn, or for one minute.
Call someone and ask how to boil water, very seriously.
Make up a love song about a vegetable.
Compose a two-line shayari for the player opposite you.
Reveal your lock-screen wallpaper and the story behind it.
Act like you’ve just won an Oscar and thank everyone here by name.
Confess to a crime you obviously didn’t commit, with details.
Do an impression of how each player laughs.
Speak like a wise old monk until your next turn.
Do the dance step you’re most ashamed of knowing.
Tell us a secret about yourself, or do ten squats.
Set an alarm labelled “be fabulous” for tomorrow morning.
Send the last picture you took to a friend with the caption “art”.
Talk for 30 seconds about why socks go missing. No stopping.
Swap names with the player to your right until your next turn.
Ask someone nearby for their honest opinion of your singing, then sing.
Describe your type using only food words.
Give a TED talk on why you’re always late.
Let the group pick a song and act it out silently.
Do your best impression of a heartbroken film hero in the rain.
Write a one-line review of your own personality, with stars.
Pretend you’re introducing a player here to your parents.
Say “I was wrong” in the most painful way possible.
Do push-ups while naming a friend for each one, up to ten.
Pretend to get a call from a celebrity and let us hear your side.
Speak with your tongue touching your teeth until your next turn.
Give the player to your left a new life plan.
Act out how you’d break into your own house.
Do a dramatic slow turn and say something shocking.
Record a voice note praising a friend and send it.
Tell us your worst pick-up line with total confidence.
Narrate the next player’s turn like a wildlife documentary.
Admit one thing you do that you complain about in others.
Defend the worst film you love for 30 seconds.
Say a goodbye so emotional that someone claps.
Tell us which player you’d trust with a secret, and why.
Do an impression of the group’s most dramatic member.
Look for the funniest thing within arm’s reach and present it.
Swear an oath of loyalty to the host.
Turn a normal sentence into gossip.
Thank someone here for something real.
Act like you’ve forgotten who everybody is until your next turn.
Finish this sentence honestly: “Nobody knows that I…”
`),
  },
};
export type TruthOrDarePack = keyof typeof TRUTH_OR_DARE_PACKS;
