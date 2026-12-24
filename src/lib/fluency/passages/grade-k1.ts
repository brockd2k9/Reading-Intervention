import type { PassageSource } from '../types';

// Kindergarten and Grade 1 passages. Original writing for Reading Intervention Manager.
export const GRADE_K1: PassageSource[] = [
  // ---------------- Kindergarten ----------------
  {
    id: 'flp-k-01',
    title: 'Pip Digs a Pit',
    text: `Pip is a pup. Pip can dig.

Pip digs a pit in the mud. Dig, dig, dig! Pip gets wet. Pip gets red mud on his leg.

Mom sees the pit. "Pip, get in the tub!"`,
    grade: 'K',
    difficulty: 'beginning',
    genre: 'fiction',
    style: 'Animal story',
    topic: 'animals',
    phonicsFocus: ['short-vowels'],
    vocabulary: ['pit', 'mud', 'tub'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What does Pip dig?', options: ['a pit', 'a box', 'a hat'], answer: 'a pit' },
      { id: 'q2', kind: 'tf', prompt: 'Pip gets wet.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Where does Pip have to go at the end?', answer: 'In the tub.' },
    ],
  },
  {
    id: 'flp-k-02',
    title: 'Frogs Hop and Swim',
    text: `A frog can hop. A frog can swim.

A frog has big legs. The legs help it jump up and off a log.

A frog can sit on a lily pad. It can get a bug to eat. Yum!`,
    grade: 'K',
    difficulty: 'beginning',
    genre: 'nonfiction',
    style: 'Animal facts',
    topic: 'animals',
    phonicsFocus: ['short-vowels'],
    vocabulary: ['frog', 'log', 'pad'],
    questions: [
      { id: 'q1', kind: 'tf', prompt: 'A frog can swim.', answer: 'true' },
      { id: 'q2', kind: 'mc', prompt: 'What does a frog eat?', options: ['a bug', 'a bun', 'a nut'], answer: 'a bug' },
      { id: 'q3', kind: 'short', prompt: 'What helps a frog jump?', answer: 'Its big legs.' },
    ],
  },
  {
    id: 'flp-k-03',
    title: 'Mud on My Boots',
    text: `It is wet. It is a rainy day. I put on my red boots and my hat.

I run to the big puddle. Splash! I jump in it.

Mud is on my boots. Mud is on my socks. Mud is on my cat! Get back in, Cat.

Mom gets a rag. We rub and rub. The mud is off, but my cat is mad at me.`,
    grade: 'K',
    difficulty: 'developing',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'weather',
    phonicsFocus: ['short-vowels'],
    vocabulary: ['puddle', 'boots', 'socks'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What color are the boots?', options: ['red', 'tan', 'black'], answer: 'red' },
      { id: 'q2', kind: 'tf', prompt: 'The day is hot and dry.', answer: 'false' },
      { id: 'q3', kind: 'open', prompt: 'What do you like to do on a rainy day?' },
    ],
  },
  {
    id: 'flp-k-04',
    title: 'The Sun in the Sky',
    text: `The sun is up in the sky. It is big and hot.

The sun gives us light. It helps plants get big.

At night, we cannot see the sun. Then it is dark, and we go to bed.`,
    grade: 'K',
    difficulty: 'developing',
    genre: 'informational',
    style: 'Science facts',
    topic: 'space',
    phonicsFocus: ['general'],
    vocabulary: ['sun', 'light', 'plants'],
    questions: [
      { id: 'q1', kind: 'tf', prompt: 'The sun is small and cold.', answer: 'false' },
      { id: 'q2', kind: 'mc', prompt: 'What does the sun give us?', options: ['light', 'snow', 'mud'], answer: 'light' },
      { id: 'q3', kind: 'short', prompt: 'What do we do when it is dark at night?', answer: 'We go to bed.' },
    ],
  },
  {
    id: 'flp-k-05',
    title: 'Nia Packs Her Bag',
    text: `Nia gets her bag. It is time for school.

She puts in a pen. She puts in a pad. She puts in a big red cup.

"Is that all, Nia?" asks Dad.

"No! My lunch!" Nia grabs it and runs to the bus.`,
    grade: 'K',
    difficulty: 'intermediate',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'school',
    phonicsFocus: ['short-vowels'],
    vocabulary: ['bag', 'pen', 'lunch'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What does Nia almost forget?', options: ['her lunch', 'her pen', 'her hat'], answer: 'her lunch' },
      { id: 'q2', kind: 'tf', prompt: 'Mom talks to Nia.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'Where does Nia run at the end?', answer: 'To the bus.' },
    ],
  },
  {
    id: 'flp-k-06',
    title: 'Fish in the Class Tank',
    text: `We have a fish in a tank. The fish is red and thin.

Seth has fish duty. He drops in a pinch of food. The fish gulps it up.

Shh! The fish naps. We will check on it at lunch.`,
    grade: 'K',
    difficulty: 'intermediate',
    genre: 'fiction',
    style: 'Classroom story',
    topic: 'school',
    phonicsFocus: ['digraphs'],
    vocabulary: ['tank', 'pinch', 'check'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Who feeds the fish?', options: ['Seth', 'the teacher', 'Mom'], answer: 'Seth' },
      { id: 'q2', kind: 'tf', prompt: 'The fish is red.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What does the fish do after it eats?', answer: 'It naps.' },
    ],
  },
  {
    id: 'flp-k-07',
    title: 'A Box for Dad',
    text: `Dad has a big box. What is in it?

Ben tugs the lid. It is a tent!

Dad and Ben set up the tent in the yard. Ben gets his pillow. Dad gets a snack. They sit in the tent and look up at the sky.

Ben spots the moon. Dad spots a bat. "Can we nap in the tent?" asks Ben. Dad nods. "Yes, we can!"`,
    grade: 'K',
    difficulty: 'advanced',
    genre: 'narrative',
    style: 'Family story',
    topic: 'family',
    phonicsFocus: ['short-vowels'],
    vocabulary: ['tent', 'yard', 'lid'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What is in the box?', options: ['a tent', 'a bike', 'a dog'], answer: 'a tent' },
      { id: 'q2', kind: 'tf', prompt: 'They set up the tent in the yard.', answer: 'true' },
      { id: 'q3', kind: 'open', prompt: 'What would you bring into a tent?' },
    ],
  },
  {
    id: 'flp-k-08',
    title: 'The Ice Pop Drips',
    text: `Pam has an ice pop. It is red and cold.

Pam sits on the step in the hot sun. Drip, drip, drip! The ice pop melts.

Pam licks it fast. Now her chin is red!`,
    grade: 'K',
    difficulty: 'beginning',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'science',
    phonicsFocus: ['short-vowels'],
    vocabulary: ['drip', 'melts', 'chin'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What color is the ice pop?', options: ['red', 'green', 'blue'], answer: 'red' },
      { id: 'q2', kind: 'tf', prompt: 'The ice pop melts in the sun.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What makes the ice pop melt?', answer: 'The hot sun.' },
    ],
  },
  {
    id: 'flp-k-09',
    title: 'Omar Kicks the Ball',
    text: `Omar has a ball. He kicks it to Gus. Gus kicks it back.

Kick! The ball hits a tree and rolls in the grass.

Omar runs fast. He gets the ball and kicks it in the net. "Yes!" yells Gus.`,
    grade: 'K',
    difficulty: 'developing',
    genre: 'fiction',
    style: 'Sports story',
    topic: 'sports',
    phonicsFocus: ['short-vowels', 'blends'],
    vocabulary: ['kicks', 'grass', 'net'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What does the ball hit?', options: ['a tree', 'a car', 'a cat'], answer: 'a tree' },
      { id: 'q2', kind: 'tf', prompt: 'Omar kicks the ball in the net.', answer: 'true' },
    ],
  },
  {
    id: 'flp-k-10',
    title: 'Trucks and Vans',
    text: `A truck can go on the road. It can carry big things.

A van can go on the road too. A van can take a lot of kids.

A bus is long. It has lots of seats for people. Can you see a bus on your street?`,
    grade: 'K',
    difficulty: 'intermediate',
    genre: 'nonfiction',
    style: 'Informational',
    topic: 'transportation',
    phonicsFocus: ['general'],
    vocabulary: ['truck', 'van', 'road'],
    questions: [
      { id: 'q1', kind: 'tf', prompt: 'A van can take a lot of kids.', answer: 'true' },
      { id: 'q2', kind: 'mc', prompt: 'Which one can carry big things?', options: ['a truck', 'a van', 'a bus'], answer: 'a truck' },
    ],
  },

  // ---------------- Grade 1 ----------------
  {
    id: 'flp-1-01',
    title: "Chen's Lunch Bag",
    text: `Chen opens his lunch bag at school. What did Dad pack?

First he finds a ham sandwich. Then he finds a bunch of grapes and a thick slice of cheese.

At the bottom is a shell from the beach and a note. The note says, "Have a fun day, champ!"

Chen smiles. He shows the shell to his pal Josh.`,
    grade: '1',
    difficulty: 'developing',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'everyday',
    phonicsFocus: ['digraphs'],
    vocabulary: ['bunch', 'thick', 'shell'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Who packed the lunch?', options: ['Dad', 'Chen', 'Josh'], answer: 'Dad' },
      { id: 'q2', kind: 'tf', prompt: 'There is a note in the bag.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What does Chen show to Josh?', answer: 'The shell from the beach.' },
    ],
  },
  {
    id: 'flp-1-02',
    title: 'The Plum Snack Stand',
    text: `Brad and his sister Gwen set up a snack stand on the block. They had a stack of plums and a jug of cold milk.

A man stopped and got a plum. A girl on a bike got a cup of milk. Then it got still. No one came.

"Let's clap and sing!" said Gwen. They did, and kids from the block ran up to see. Soon the plums were gone.`,
    grade: '1',
    difficulty: 'intermediate',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'community',
    phonicsFocus: ['blends'],
    vocabulary: ['stand', 'stack', 'block'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What did Brad and Gwen sell?', options: ['plums and milk', 'cookies and juice', 'apples and tea'], answer: 'plums and milk' },
      { id: 'q2', kind: 'tf', prompt: 'Lots of people came at first and never stopped.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What did they do when no one came?', answer: 'They clapped and sang.' },
    ],
  },
  {
    id: 'flp-1-03',
    title: 'How a Snail Gets Around',
    text: `A snail has a shell on its back. The shell is its home. When it is scared, the snail can tuck inside.

A snail has one big foot. It moves very slowly. It makes slime under its foot so it can slide along.

Look for snails after it rains. You may see a shiny trail where one has been.`,
    grade: '1',
    difficulty: 'intermediate',
    genre: 'nonfiction',
    style: 'Animal facts',
    topic: 'animals',
    phonicsFocus: ['general'],
    vocabulary: ['slime', 'slide', 'trail'],
    questions: [
      { id: 'q1', kind: 'tf', prompt: 'A snail moves very fast.', answer: 'false' },
      { id: 'q2', kind: 'mc', prompt: 'How many feet does a snail have?', options: ['one', 'two', 'four'], answer: 'one' },
      { id: 'q3', kind: 'short', prompt: 'When is a good time to look for snails?', answer: 'After it rains.' },
    ],
  },
  {
    id: 'flp-1-04',
    title: "Jade's Kite",
    text: `Jade made a kite. She used tape, a stick, and a page from an old map. She gave it a long tail.

On a windy day, Jade and her uncle Mike rode their bikes to the lake. Jade let the kite rise. It went up, up, up! It dove and then rose again.

"It looks like a bird!" said Mike.

Jade held the line tight. She did not want the wind to pull it away.

At five o'clock, the wind came to a stop. The kite drifted down to the grass. Jade wound up the line and smiled. "Same time next week?" she asked.`,
    grade: '1',
    difficulty: 'advanced',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'weather',
    phonicsFocus: ['silent-e'],
    vocabulary: ['kite', 'tail', 'windy'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Where did Jade fly her kite?', options: ['at the lake', 'at school', 'in the house'], answer: 'at the lake' },
      { id: 'q2', kind: 'tf', prompt: 'Jade made the kite with a page from a map.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What did Mike say the kite looked like?', answer: 'A bird.' },
    ],
  },
  {
    id: 'flp-1-05',
    title: 'Rain on the Farm',
    text: `Farmers need rain. Rain helps seeds grow into plants. It fills ponds so cows and sheep can drink.

When the rain does not come, the ground gets dry. Plants may wilt. Farmers wait and hope for a wet day.

After a good rain, the fields turn green. The corn grows tall, and the beans get big. That means there will be food to eat.`,
    grade: '1',
    difficulty: 'advanced',
    genre: 'informational',
    style: 'Informational',
    topic: 'agriculture',
    phonicsFocus: ['vowel-teams'],
    vocabulary: ['farmers', 'wilt', 'fields'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What happens to plants when it is too dry?', options: ['They may wilt.', 'They turn blue.', 'They grow faster.'], answer: 'They may wilt.' },
      { id: 'q2', kind: 'tf', prompt: 'Rain fills ponds for animals to drink.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Why do farmers need rain?', answer: 'Rain helps seeds grow and gives animals water to drink.' },
    ],
  },
  {
    id: 'flp-1-06',
    title: 'Stars on a Clear Night',
    text: `On a clear night, step outside and look up. You may see lots of tiny lights. Those lights are stars.

Stars look small, but they are huge balls of hot gas. They seem tiny because they are so far away.

Our sun is a star, too. It is the star that is closest to us. That is why it looks so big and bright.

In the day, the sun shines so much that we cannot see the other stars.`,
    grade: '1',
    difficulty: 'intermediate',
    genre: 'informational',
    style: 'Science facts',
    topic: 'space',
    phonicsFocus: ['long-vowels'],
    vocabulary: ['stars', 'huge', 'closest'],
    questions: [
      { id: 'q1', kind: 'tf', prompt: 'The sun is a star.', answer: 'true' },
      { id: 'q2', kind: 'mc', prompt: 'Why do stars look tiny?', options: ['They are far away.', 'They are made of paper.', 'They are very cold.'], answer: 'They are far away.' },
      { id: 'q3', kind: 'short', prompt: 'Why can we not see other stars in the day?', answer: 'The sun shines so much (it is too bright).' },
    ],
  },
  {
    id: 'flp-1-07',
    title: 'A Train Ride to See Grandpa',
    text: `Rosa and her mom rode the train to see Grandpa. They sat by the window.

The train went past a lake and a big green field. Rosa waved at a goat. She ate a peach and read a book.

When the train slowed down, Rosa could see Grandpa on the platform. He held up a sign that said, "Welcome, Rosa!"

Rosa ran and gave him a big hug.`,
    grade: '1',
    difficulty: 'advanced',
    genre: 'narrative',
    style: 'Family story',
    topic: 'transportation',
    phonicsFocus: ['long-vowels', 'vowel-teams'],
    vocabulary: ['window', 'platform', 'waved'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Who did Rosa go to see?', options: ['Grandpa', 'her teacher', 'her aunt'], answer: 'Grandpa' },
      { id: 'q2', kind: 'tf', prompt: 'Rosa waved at a goat.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What did Grandpa hold up?', answer: 'A sign that said "Welcome, Rosa!"' },
    ],
  },
  {
    id: 'flp-1-08',
    title: 'Our Class Garden',
    text: `Our class has a garden by the park. In March, we turned the dirt with a fork. Then we planted corn and carrots in short rows.

Every morning, Marcus fills the watering can. Carla checks for weeds. I count the sprouts and write the number on a chart.

The corn is taller than my arm now. We will pick it in the fall and share it with our families.

My part is the carrots. I tug one up to check on it. It is short and orange, with dirt stuck to the sides. Not yet!`,
    grade: '1',
    difficulty: 'advanced',
    genre: 'narrative',
    style: 'Classroom story',
    topic: 'school',
    phonicsFocus: ['r-controlled'],
    vocabulary: ['garden', 'sprouts', 'chart'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What does Carla do?', options: ['checks for weeds', 'fills the can', 'counts the sprouts'], answer: 'checks for weeds' },
      { id: 'q2', kind: 'tf', prompt: 'The class planted corn and carrots.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What will the class do with the corn?', answer: 'Pick it in the fall and share it with their families.' },
    ],
  },
  {
    id: 'flp-1-09',
    title: 'Birds Build Nests',
    text: `In spring, many birds build nests. A nest is a safe place for eggs.

First, a bird looks for a good spot. It might pick a branch, a bush, or a corner under a porch roof.

Then the bird gets to work. It carries twigs, grass, mud, and bits of fur in its beak. It turns and presses them into a cup shape.

It is hard work, but the bird does not stop until the nest is done.

Last, the bird lays its eggs in the nest. It sits on them to keep them warm. In about two weeks, the eggs hatch, and baby birds chirp for food.`,
    grade: '1',
    difficulty: 'advanced',
    genre: 'nonfiction',
    style: 'Sequence of steps',
    topic: 'animals',
    phonicsFocus: ['r-controlled', 'blends'],
    vocabulary: ['nest', 'twigs', 'beak'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What does a bird do first?', options: ['looks for a good spot', 'lays eggs', 'sings a song'], answer: 'looks for a good spot' },
      { id: 'q2', kind: 'tf', prompt: 'Birds carry twigs in their beaks.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Name two things a bird uses to make a nest.', answer: 'Any two: twigs, grass, mud, fur.' },
    ],
  },
  {
    id: 'flp-1-10',
    title: 'The Wobbly Tooth',
    text: `Leo had a wobbly tooth. He wiggled it with his tongue all day.

At dinner, Leo bit into an apple. Crunch! Something felt funny. He opened his hand, and there was his tooth!

"Look, Mama!" Leo grinned. There was a gap in his smile.

That night, Leo put the tooth in a little cup by his bed so he would not lose it.`,
    grade: '1',
    difficulty: 'intermediate',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'family',
    phonicsFocus: ['general'],
    vocabulary: ['wobbly', 'wiggled', 'gap'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What was Leo eating when his tooth came out?', options: ['an apple', 'a sandwich', 'soup'], answer: 'an apple' },
      { id: 'q2', kind: 'tf', prompt: 'Leo lost his tooth at school.', answer: 'false' },
      { id: 'q3', kind: 'open', prompt: 'Have you ever had a wobbly tooth? Tell about it.' },
    ],
  },
  {
    id: 'flp-1-11',
    title: 'Fire Trucks Help Us',
    text: `A fire truck is big and red. It has lights and a loud siren so cars will move out of the way.

The truck carries a long hose and tall ladders. Firefighters use the hose to spray water. They climb the ladders to reach high windows.

Firefighters do more than put out fires. They teach kids how to stay safe and help people who are hurt.`,
    grade: '1',
    difficulty: 'intermediate',
    genre: 'informational',
    style: 'Community helpers',
    topic: 'community',
    phonicsFocus: ['general'],
    vocabulary: ['siren', 'hose', 'ladders'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Why does a fire truck have a siren?', options: ['so cars move out of the way', 'to play music', 'to wake up birds'], answer: 'so cars move out of the way' },
      { id: 'q2', kind: 'tf', prompt: 'Firefighters only put out fires.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What do firefighters use the ladders for?', answer: 'To reach high windows.' },
    ],
  },
  {
    id: 'flp-1-12',
    title: 'A Snow Fort for Three',
    text: `Snow fell all night. In the morning, Ava, Fred, and little Glen went out to play.

"Let's build a fort!" said Ava. They packed snow into blocks and stacked them up. Fred made the walls thick. Glen patted the top flat.

The fort was snug. The three kids crept in and sat close. Then Glen sneezed, and a clump of snow fell on Fred's hat. Everyone laughed.`,
    grade: '1',
    difficulty: 'advanced',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'weather',
    phonicsFocus: ['blends'],
    vocabulary: ['fort', 'stacked', 'clump'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What did the kids build?', options: ['a fort', 'a snowman', 'a sled'], answer: 'a fort' },
      { id: 'q2', kind: 'tf', prompt: 'Snow fell on Fred\'s hat.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What made the snow fall?', answer: 'Glen sneezed.' },
    ],
  },
  {
    id: 'flp-1-13',
    title: 'A Squirrel Gets Ready for Winter',
    text: `A gray squirrel is busy in the fall. It runs up and down the trees all day.

The squirrel finds nuts and seeds. It digs a little hole and hides a nut in the dirt. Then it digs one more hole and hides one more nut.

When winter comes, food is hard to find. The squirrel sniffs the ground to find the nuts it hid.

It does not find them all. Some of the nuts stay in the ground. In spring, they may grow into new trees!`,
    grade: '1',
    difficulty: 'advanced',
    genre: 'informational',
    style: 'Animal facts',
    topic: 'animals',
    phonicsFocus: ['vowel-teams'],
    vocabulary: ['squirrel', 'sniffs', 'winter'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Where does the squirrel hide nuts?', options: ['in the dirt', 'in a box', 'in the pond'], answer: 'in the dirt' },
      { id: 'q2', kind: 'tf', prompt: 'The squirrel finds every nut it hid.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What can happen to the nuts the squirrel does not find?', answer: 'They may grow into new trees.' },
    ],
  },
  {
    id: 'flp-1-14',
    title: "Maya's First Swim Lesson",
    text: `Maya stood at the edge of the pool. The water looked deep.

"Hold on to the wall and kick," said Coach Dee. Maya kicked hard. Splash!

Next, she held a foam board and kicked across the pool. Coach Dee walked next to her.

"You did it!" said Coach Dee. Maya could not wait to come back next week.`,
    grade: '1',
    difficulty: 'beginning',
    genre: 'narrative',
    style: 'Sports story',
    topic: 'sports',
    phonicsFocus: ['general'],
    vocabulary: ['edge', 'foam', 'board'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What did Maya hold to kick across the pool?', options: ['a foam board', 'a ball', 'a rope'], answer: 'a foam board' },
      { id: 'q2', kind: 'tf', prompt: 'Maya wants to come back next week.', answer: 'true' },
    ],
  },
  {
    id: 'flp-1-15',
    title: 'Ants Work Together',
    text: `Ants are small, but they are strong. An ant can carry a crumb that is bigger than its own body.

Ants live in big groups called colonies. Many ants dig tunnels under the ground. The tunnels have rooms for eggs and for food.

When an ant finds food, it leaves a smell on the path back home. Other ants follow the smell to get to the food. Then they all help carry it home.`,
    grade: '1',
    difficulty: 'beginning',
    genre: 'nonfiction',
    style: 'Animal facts',
    topic: 'animals',
    phonicsFocus: ['blends'],
    vocabulary: ['colonies', 'tunnels', 'crumb'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What is a big group of ants called?', options: ['a colony', 'a hive', 'a flock'], answer: 'a colony' },
      { id: 'q2', kind: 'tf', prompt: 'An ant is too weak to carry a crumb.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'How do other ants find the food?', answer: 'They follow the smell the first ant left on the path.' },
    ],
  },
];
