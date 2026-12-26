/**
 * Would You Rather questions, one per line: option A | option B. All written for RECESS.
 *
 * What makes one work: both sides tempting (or both awful), so the table splits near the middle; the choice says
 * something about the person; and there's a story behind the answer. Nothing humiliating, nothing with an obvious
 * right answer. Each pack holds enough for 15 games of six questions.
 */
const lines = (text: string) => text.trim().split('\n').map((l) => l.split('|').map((x) => x.trim()) as [string, string]);

export const WYR_PACKS: Record<'classic' | 'school' | 'food' | 'powers', { label: string; prompts: readonly (readonly [string, string])[] }> = {
  classic: {
    label: 'Classic',
    prompts: lines(`
be able to fly | be invisible
never use social media again | never watch TV again
always be 10 minutes late | always be 20 minutes early
have more time | have more money
live without music | live without movies
speak every language | play every instrument
explore space | explore the deep ocean
have a rewind button | have a pause button for life
know the future | change the past
only whisper | only shout
have unlimited free travel | never pay for food again
be the funniest person in the room | be the smartest
be extremely lucky | be extremely hardworking
be famous while you’re alive | be remembered for 500 years
have one friend who’d do anything for you | have fifty friends who are great fun
always say what you’re thinking | never be able to argue back
know what everyone thinks of you | never know
be loved by strangers | be understood by your family
have a job you love that pays little | have a boring job that pays a lot
win an argument | keep the peace
be the person who plans the trip | be the person who just turns up
give up your phone for a month | give up your bed for a month
let your friends read your chats | let your parents see your search history
be stuck in a lift with your ex-best friend | be stuck in one with your boss
lose all your photos | lose all your contacts
be too hot forever | be too cold forever
live in a small house in the city | live in a huge house far from everything
have a photographic memory | be able to forget anything you choose
relive your best day once a year | erase your worst day completely
be the oldest sibling | be the youngest sibling
get honest advice that hurts | get kind words that don’t help
have dinner with your future self | have dinner with your 10-year-old self
be able to cry on demand | be able to stop crying on demand
always lose at games but have fun | always win but nobody wants a rematch
find your old diary in a public library | find your old voice notes on the radio
have your life narrated out loud | have background music only others can hear
be a brilliant singer who never performs | be a terrible singer who performs every week
work four long days | work six short days
have a personal chef | have a personal driver
wake up at 5 every day | never see a sunrise again
have a dog that can talk | have a cat that does your chores
live where it always rains | live where it never rains
apologise first every time | never get an apology
be underestimated all your life | have everyone expect too much of you
be best friends with your neighbour | never have to meet your neighbours
have one wish today | have three wishes in ten years
be known for your kindness | be known for your talent
get a standing ovation once | get a small compliment every day
only listen to songs from your school days | only listen to songs that come out this year
have a terrible haircut for a year | have no hair for three months
be able to talk your way out of anything | never get into trouble in the first place
always have a full phone battery | always have a full fuel tank
be on a survival show with your best friend | be on a quiz show with your family
be a master of one thing | be fairly good at everything
travel the world alone | stay home with everyone you love
receive a handwritten letter every week | receive a surprise visitor every month
have a messy room and a clear head | have a spotless room and a busy head
be the first to try something new | wait and hear how it went
never feel nervous again | never feel bored again
have everyone laugh at your jokes | have everyone remember your birthday
have your phone read your texts aloud | have your fridge comment on what you eat
be ten years older with more wisdom | be ten years younger with what you know now
go on holiday with no plan | go on holiday with every minute planned
be a hero nobody knows about | be famous for something you didn’t do
give up hot showers | give up air conditioning
get lost in a new city | be the guide in a city you’re tired of
own a tiny bookshop | own a tiny café
never have to sleep alone in the dark | never hear a mosquito again
hear the truth about a friend | keep a friendship that feels good
be able to call anyone in history once | be able to text the future once
always pick the slowest queue | always get the seat next to the crying baby
only wear one colour forever | never wear the same thing twice
have a job where nobody notices you | have a job where everyone watches you
have a friend who’s always late | have a friend who always cancels
swap lives with a celebrity for a week | swap lives with your best friend for a week
get a surprise party | get a quiet day with nobody around
be brave for one minute whenever you need it | be calm for one hour every day
be able to undo one message a day | be able to know when someone is lying once a day
be left out of a photo | be tagged in the worst one
make a huge decision in five seconds | think about a small one for five days
have your best friend move next door | have your best friend get your dream job
be the villain everyone loves | be the hero everyone finds annoying
live without mirrors | live without cameras
have a very long life with no surprises | have a shorter one full of adventures
know how you’ll meet your best friends in future | let it be a surprise
always have the perfect comeback | always have the perfect advice
be asked “so what’s next?” by every relative | be compared with your cousin at every function
dance at every wedding | give a speech at every wedding
carry an umbrella forever | get wet every time it rains
keep one secret forever | tell one secret to everyone
`),
  },
  school: {
    label: 'School days',
    prompts: lines(`
have homework every day | have exams every week
sit on the first bench | sit on the last bench
be the class monitor | be the sports captain
have a 2-hour lunch break | finish school at noon
repeat your favourite school year | skip straight to graduation
give a speech in assembly | sing in the annual day function
have the strictest teacher who is fair | have the nicest teacher who grades randomly
lose your homework | lose your tiffin box
have PT every period | never have PT again
write with a fountain pen forever | write with a pencil forever
be friends with the topper | be friends with the class clown
get caught passing a note | get caught sleeping in class
do the whole group project yourself | trust the group and hope
open the question paper and know nothing | forget your hall ticket at home
be called to the staff room | have your parents called to school
have attendance shortage | have a failed subject to clear
study all semester | study everything the night before
have an 8 am lecture every day | have a 5 pm lab every day
have a professor reading from slides | have a professor who asks you questions
live in a hostel with great friends and bad food | live at home with great food and a curfew
share one bathroom with twenty people | share one charger with five
be the one who books the trip | be the one who collects the money
have your crush sit next to you in an exam | have your best friend sit next to you in an exam
get full marks and no friends that year | just pass and have your best year ever
bunk one class and get caught | attend every class and be bored
wear a uniform to college | wear formals every day
get a surprise test every Monday | get a presentation every Friday
have no Wi-Fi in the hostel | have no hot water in the hostel
be placed in your dream company far away | be placed in an average one near home
write a 20-page assignment by hand | present for 20 minutes without notes
go back to the first day of school | jump to your last day of college
have your teacher find your drawing of them | have your teacher find your impression of them
lose the inter-school final by one point | not be picked for the team
be in the photo with your eyes closed | miss the class photo completely
have Maths first thing on Monday | have Maths last thing on Friday
get punished with the whole class | get praised in front of the whole class
be the last one picked in every game | be the captain who has to pick
share your lunch every day | eat alone and finish everything
find out the exam is tomorrow | find out the exam was yesterday
have the canteen free for a year | have no assignments for a year
eat the same tiffin for a year | swap tiffins with a stranger every day
be remembered as the prankster | be remembered as the genius
have a snow day in every season | have one three-month holiday a year
stand outside the class | stand on the bench
act in the school play as a tree | act in it as the lead with one day to learn the lines
have your viva first | have your viva last
get the exam answers and feel guilty | fail honestly and feel fine
write exams on a phone | write exams with your other hand
always have the pen that works | always have the friend with notes
have the best farewell party | have the best freshers’ party
teach your own class for a day | be the principal for a day
have a best friend in another section | be in the same section but another bench
be late and walk in front of everyone | miss the class and get no notes
go on the school trip with no phone | stay home with your phone
have your lab experiment explode a little | have your partner do nothing at all
play kho kho in the sun | do a written test on the rules of kho kho
get a gold star at your age | get a scholarship nobody hears about
be the teacher’s favourite | be everyone else’s favourite
have your old report cards framed at home | have your old school photos on the family group
be good at sports | be good at art
make a ten-year friend at school | make a ten-year friend at college
only have oral exams | only have open-book exams that are twice as hard
clean the classroom every day | carry everyone’s notebooks to the staff room
hear “any questions?” when you’re lost | hear “any volunteers?” when you’re sitting in front
be in the group chat that never stops | be left out of the group chat
do your internship in a big city alone | do it from home in your pyjamas
have a reunion every year | have one huge reunion after twenty years
get your marks read out loud | get your essay read out loud
have your backpack weigh nothing | have your timetable start at eleven
go through school again with your brain now | go through it again with your friends now
be good at studying but hate it | love it but never score well
learn to code in a week | learn to cook in a week
have the fan above you not work | have the bench that wobbles
win a medal for attendance | win a medal for arguing
lose your ID card on day one | lose your calculator before the Maths exam
have the class sing for your birthday | have everyone forget it
borrow a pen and never return it | lend a pen and never get it back
be the one reminding the teacher about homework | sit next to that person all year
do all your exams in one day | have exams spread over three months
have a strict warden and safe hostel | have no warden and total chaos
bring back slam books | bring back pen fights
be friends with your seniors | be admired by your juniors
get your worst teacher as a neighbour | get your worst classmate as a colleague
play antakshari on the bus | sleep the whole way
finish the paper an hour early and doubt yourself | finish in the last second and feel sure
have your notes shared with everyone | have nobody ever ask for them
give the vote of thanks | hold the prize tray on stage
have no PT for a year | have no lunch break for a month
go on an industrial visit that’s boring | sit in a seminar that’s longer
throw your cap at graduation | dance at graduation
`),
  },
  food: {
    label: 'Food fights',
    prompts: lines(`
eat only biryani forever | eat only dosa forever
give up chocolate | give up chips
always eat spicy food | never eat spicy food
have chai forever | have coffee forever
eat street food every day | eat home food every day
only eat breakfast foods | never eat breakfast foods again
eat a raw onion | drink a glass of pickle juice
have dessert before every meal | never have dessert
eat pizza with pineapple | eat biryani with ketchup
find elaichi in every bite of biryani | find no aloo in your samosa
give up rice | give up bread and rotis
eat with your hands forever | eat with chopsticks forever
have pani puri with no pani | have pav bhaji with no butter
eat Maggi raw | eat Maggi overcooked and soggy
never eat cheese again | never eat ice cream again
only drink water | never drink plain water
cook every meal yourself | never be allowed in a kitchen
have your mother’s cooking abroad | have any restaurant in the world delivered
eat the last slice and feel guilty | offer it and regret it
split the bill equally after eating little | pay only for what you ate and look stingy
eat something you can’t identify | eat something you can identify and hate
have every meal slightly too salty | have every meal slightly too sweet
give up mangoes | give up every other fruit
have ice cream that never melts | have chai that never goes cold
have a buffet once a week | have one perfect dish every day
eat dinner at 5 pm | eat dinner at midnight
have no midnight snacks | have no breakfast
eat the corner piece of the cake | eat the middle piece
have crunchy chips that are plain | have soft chips with the best masala
drink cold coffee in winter | drink hot chai in peak summer
eat vada pav in Mumbai | eat chole bhature in Delhi
eat Hyderabadi biryani | eat Lucknowi biryani
have extra gravy | have extra crispy bits
order the same thing always | order something new every time
share your fries | share your dessert
have idli for a month | have paratha for a month
let a friend order for you | order for the whole table
eat a chilli | eat a spoon of plain salt
have unlimited momos | have unlimited gulab jamun
give up garlic | give up onions
only eat food that’s green | only eat food that’s white
wait an hour for great food | get average food in five minutes
have burnt toast every day | have stale biscuits with great chai
eat lunch in complete silence | eat lunch with someone who never stops talking
have a friend who eats off your plate | have a friend who photographs every plate
never eat at weddings | only eat at weddings
eat a dish you made at age ten | eat a dish your friend is making for the first time
have curd rice when you’re sad | have chocolate when you’re sad
drop your ice cream after one lick | get the wrong flavour
have paneer in everything | have potato in everything
taste everything twice as strongly | taste everything half as much
have a fridge that refills with fruit | have a cupboard that refills with snacks
eat breakfast for dinner | eat dinner for breakfast
only eat cold food | only drink warm drinks
have the best meal of your life once more | try a hundred new good ones
eat jalebi with rabri | eat jalebi with fafda
give up sauces and chutneys | give up fried food
run out of milk at chai time | run out of sugar at chai time
have your food touch on the plate | have everything in separate bowls
drink a karela juice every morning | wake up at five every morning
be a food critic with a tiny appetite | be always hungry and love everything
eat instant noodles in the mountains | eat a five-star dinner at home alone
have popcorn at every movie | have no ads at any movie
eat your favourite dish once a year | eat it every day until you’re sick of it
have a chef who’s a bully | have a kind cook who’s terrible
find half a worm in an apple | find a hair in your soup
drink nimbu paani forever | drink cola forever
give up your comfort food | give up your comfort show
eat a whole cake alone | share one cupcake with ten people
only eat what you can grow | only eat what comes in a packet
have a tiffin packed with a note every day | have a surprise food parcel once a month
have a sweet tooth | have a love for spice
eat a dish named after you | name a dish after your best friend
have Sunday lunch with twenty relatives | have Sunday lunch alone with a film
always overcook rice | always undercook dal
never have to wash dishes | never have to cut onions
eat a mystery box every Friday | know your menu for the whole year
have your drink spill every time | have your food arrive last every time
eat kulfi on a hot day | eat pakoras on a rainy day
have aam papad | have imli candy
eat at a famous place with a long queue | eat at an empty place nobody has heard of
lose your sense of smell for a month | lose your sense of taste for a week
have pickle with everything | never have pickle again
have a pizza with no cheese | have a burger with no bun
have the chef’s special | ask what the next table is having
eat too much at a wedding | be too late for the food at a wedding
have only one spice forever | have every spice but never salt
be served last but get extra | be served first and get less
eat something very healthy that’s bland | eat something delicious you’ll regret
be able to eat anything without getting full | feel full after one bite and save money
`),
  },
  powers: {
    label: 'Superpowers and what-ifs',
    prompts: lines(`
read minds | see through walls
teleport | time travel
control the weather | talk to animals
never need sleep | never need food
be super strong | be super fast
breathe underwater | survive in space
shape-shift | duplicate yourself
heal others | heal yourself instantly
fly at walking speed | run at the speed of a train
be invisible only when nobody’s looking | fly only one foot off the ground
hear every conversation in the building | see everything on the street from your bed
pause time for ten seconds | rewind time by ten seconds
know every language but speak too loudly | know one secret about everyone you meet
have a clone who does your work | have a clone who goes to family functions for you
move things with your mind, but only paper | control fire, but only candles
be able to swap bodies for a day | be able to swap skills for a day
visit the past as a ghost | visit the future as a tourist
have a dragon the size of a cat | have a cat the size of a dragon
be a superhero with a silly costume | be a sidekick with a brilliant one
have a secret identity | have everyone know and cheer
live in a world with magic but no internet | live with internet but no magic
have a magic pen that writes any exam | have a magic bag that never gets heavy
grow back a year younger each birthday | age normally but never fall ill
see ten seconds ahead | see one hour ahead once a week
be able to breathe fire | be able to freeze water
always land on your feet | always find a way out
talk to plants | talk to machines
become tiny at will | become huge at will
own a time machine that only goes back | own one that only goes forward
have a robot friend | have an alien friend
live on Mars with your friends | live on Earth as the only human
know when you’re being lied to | be able to lie perfectly
have a map to every lost thing | have a key to every door
be able to stop any fight | be able to win any fight
have a theme song when you enter a room | have slow motion whenever you walk away
never get tired | never get hurt
have the memory of an elephant | have the eyesight of an eagle
control dreams | record dreams and watch them later
bring one book character to life | step into one book for a day
bring back dinosaurs | bring back a lost civilisation
be able to make anyone laugh | be able to make anyone feel calm
control traffic lights | always find parking
have wings you can’t hide | have a tail you can’t hide
have super hearing | have super smell
be a wizard with a broken wand | be a knight with a talking sword
turn anything into gold | turn anything into food
swim with whales | fly with eagles
fast-forward through boring things | replay good things
see everyone’s age above their head | see everyone’s mood above their head
have an extra hour every day | have an extra day every week
wake up as a different person each month | stay you, but wake up in a different country each month
have a twin nobody knows about | have a shadow that gives advice
be able to pass through walls | be able to climb them
speak to your ancestors | speak to your great-grandchildren
live in a treehouse city | live in an underwater city
be a ghost for a day | be your own pet for a day
be the last person to leave Earth | be the first to arrive somewhere new
always know the right thing to say | always know the right time to leave
have lightning speed but only backwards | have great strength but only on Tuesdays
have a genie with a bad attitude | have a fairy godmother with bad taste
fix anything that’s broken | find anyone who’s missing
have one real superpower and keep it secret | pretend to have one and be believed
meet yourself from another universe | meet the person you’d have been if one thing changed
be the hero with a sad backstory | be the villain with a good point
have a cape | have a cool car
have a spaceship you can’t steer | have a ship that sails itself but won’t tell you where
be able to skip any queue | be able to skip any conversation
never lose anything | never forget anything
be able to charge phones by touch | be able to boost Wi-Fi by standing there
jump into any photo | jump into any song
have the world freeze when you sneeze | have the lights flicker when you’re angry
control one person for an hour | control yourself perfectly for a year
be able to taste colours | be able to see sounds
have a haunted house for free | pay full rent for a normal one
be immortal | live one perfect lifetime
get three small wishes | get one enormous wish
have a tiny black hole for rubbish | have a tiny sun for the garden
save the world and be blamed | save one person and be thanked
be raised by wolves | be raised by robots
be the strongest person alive | be the kindest person alive
have x-ray vision that never switches off | read minds but only of dogs
be chased by a slow monster forever | be chased by a fast one once
find a door to another world | find a button marked “do not press”
have a sidekick | be a lone hero
live in your favourite game | live in your favourite film
have a pet phoenix | have a pet unicorn
know how your story ends | keep turning the pages
be able to delay the rain | be able to call the rain
have a suit that fits every occasion | have shoes that take you anywhere
become a legend by accident | become a legend after years of work
`),
  },
};
export type WyrPack = keyof typeof WYR_PACKS;
