import type { PassageSource } from '../types';

// Grade 3 built-in passages. Original writing for Reading Intervention Manager.
export const GRADE_3: PassageSource[] = [
  {
    id: 'flp-3-01',
    title: "The Bubbling Jar on Grandpa's Counter",
    text: `All week, Leo noticed something strange in Grandpa Walt's kitchen. A glass jar sat next to the toaster, and the pale goo inside it kept changing. On Monday it was flat. By Tuesday it had puffed up halfway to the lid, and tiny bubbles pressed against the glass.

"Grandpa, I think your jar is alive," Leo said.

Grandpa laughed. "You're closer than you think. That's my sourdough starter. It's just flour and water, but it's full of tiny living things: wild yeast and bacteria. The yeast eat the flour and burp out gas. The gas makes those bubbles."

Leo wrinkled his nose. "So your bread is made of burps?"

"In a way," Grandpa admitted. "Every day I feed the starter a spoonful of flour and a splash of water. Then I scoop some out to mix into my dough. The bubbles help the bread rise, and the bacteria give it a tangy flavor."

On Saturday, Leo helped knead the dough on a floured board. That evening, the whole house smelled warm and toasty. Leo bit into a crunchy slice and decided he didn't mind eating burps one bit.`,
    grade: '3',
    difficulty: 'developing',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'family',
    phonicsFocus: ['vowel-teams', 'multisyllabic'],
    vocabulary: ['noticed', 'starter', 'yeast', 'knead', 'flavor'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What makes the bubbles in the jar?',
        options: ['Soap in the water', 'Gas from tiny living yeast', 'Air from the toaster', 'Hot coffee'],
        answer: 'Gas from tiny living yeast',
      },
      { id: 'q2', kind: 'tf', prompt: 'Grandpa feeds the starter flour and water every day.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Why did Leo think the jar was alive?', answer: 'It kept changing, puffing up, and filling with bubbles.' },
      { id: 'q4', kind: 'open', prompt: 'How do you think Leo felt about the bread at the end of the story? What clues tell you?' },
    ],
  },
  {
    id: 'flp-3-02',
    title: 'Beavers: Builders of the Pond',
    text: `Few animals change the land around them as much as the beaver does. With strong orange front teeth that never stop growing, a beaver can chew through a small tree in a single night. It uses the branches and logs to build dams across streams.

Why would an animal block a stream? A dam slows the moving water and turns it into a calm, deep pond. Beavers feel safest in deep water, where they can swim away from foxes, wolves, and other hunters. Beavers are clumsy on land, but in the water they are powerful swimmers. Their wide, flat tails work like rudders, and their back feet are webbed like a duck's.

In the middle of the pond, a beaver family builds a lodge out of sticks and mud. From the outside, a lodge looks like a messy pile of branches. Inside, it has a dry room above the water line where the family sleeps and raises its young. The doorways are underwater, so most visitors can't get in.

A beaver pond helps many other creatures too. Frogs, ducks, fish, and dragonflies all find homes in the still water. Scientists sometimes call beavers "ecosystem engineers" because their work shapes a whole community of plants and animals.`,
    grade: '3',
    difficulty: 'intermediate',
    genre: 'informational',
    style: 'Animal science',
    topic: 'animals',
    phonicsFocus: ['multisyllabic', 'diphthongs'],
    vocabulary: ['dams', 'lodge', 'rudders', 'clumsy', 'engineers'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Why do beavers build dams?',
        options: ['To catch fish for dinner', 'To make a deep pond where they feel safe', 'To keep their teeth short', 'To stop ducks from swimming'],
        answer: 'To make a deep pond where they feel safe',
      },
      { id: 'q2', kind: 'tf', prompt: 'The doorways of a beaver lodge are underwater.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: "How is a beaver's tail helpful?", answer: 'It works like a rudder to help the beaver steer when it swims.' },
      { id: 'q4', kind: 'short', prompt: 'Why might scientists call beavers engineers?', answer: 'They build things that change the land and water, the way engineers do.' },
    ],
  },
  {
    id: 'flp-3-03',
    title: "Benjamin Franklin's Curious Mind",
    text: `Benjamin Franklin was born in Boston in the early 1700s, one of the youngest children in a very large family. He only went to school for about two years. After that, he worked in his older brother's print shop, where he set tiny metal letters into rows to print pages. Ben never stopped learning, though. He read every book he could borrow.

As a young man, Ben moved to Philadelphia and opened his own printing business. He wanted his city to be a better place to live, so he helped start a lending library, where people could share books. He also helped form a volunteer fire company.

Ben was curious about the natural world, too. Many people in his time did not know what lightning really was. Ben believed it was a form of electricity. He proposed putting a pointed metal pole called a lightning rod on top of buildings. A lightning rod guides lightning safely into the ground so it doesn't set buildings on fire. Later, Franklin wrote about an experiment in which he flew a kite during a storm to test his idea. Experts today warn that this is extremely dangerous, so no one should ever try it.

He invented other useful things, including bifocal glasses, which let a person see both near and far through the same pair of lenses. Later in life, Franklin became a leader who helped the new United States form its government. He never ran out of questions.`,
    grade: '3',
    difficulty: 'advanced',
    genre: 'nonfiction',
    style: 'Biography-style informational',
    topic: 'history',
    phonicsFocus: ['multisyllabic'],
    vocabulary: ['curious', 'electricity', 'experiment', 'volunteer', 'invented', 'bifocal'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What did Franklin believe lightning was?',
        options: ['A kind of fire from the sun', 'A form of electricity', 'A loud kind of wind', 'Light bouncing off clouds'],
        answer: 'A form of electricity',
      },
      { id: 'q2', kind: 'tf', prompt: 'Benjamin Franklin went to school for many years.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What does a lightning rod do?', answer: 'It guides lightning safely into the ground so buildings do not catch fire.' },
      { id: 'q4', kind: 'short', prompt: 'Why do you think Franklin helped start a lending library?', answer: 'He loved reading and wanted people to be able to share books.' },
      { id: 'q5', kind: 'open', prompt: "Which of Franklin's ideas do you think helped people the most? Explain." },
    ],
  },
  {
    id: 'flp-3-04',
    title: 'Diary of a Rainy Field Trip',
    text: `Dear Diary,

Today was supposed to be the best day of third grade. Our class was going to the apple orchard. I wore my favorite yellow boots and packed two peanut butter sandwiches.

When we climbed on the bus, the sky was gray. By the time we got to the orchard, it was pouring. Raindrops drummed on the roof so loudly that Ms. Ortiz had to shout. Everyone groaned. I thought the trip was ruined.

Then the farmer, Mr. Pike, waved us into his big red barn. He showed us a machine that washes apples and sorts them by size. Next, he let us taste three kinds of apples. I liked the sour green one best, even though it made my whole face scrunch up.

Later, the rain slowed to a drizzle, so we each picked one apple from the nearest tree. Mine has a funny bump on the side. I'm not going to eat it yet. I'm going to keep it on my desk for one more day, to remember the trip that wasn't ruined after all.

Your friend,
Danny`,
    grade: '3',
    difficulty: 'beginning',
    genre: 'narrative',
    style: 'Diary entry',
    topic: 'weather',
    phonicsFocus: ['r-controlled'],
    vocabulary: ['orchard', 'groaned', 'ruined', 'sorts', 'drizzle'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Where was the class going on the field trip?',
        options: ['A pumpkin farm', 'An apple orchard', 'A science museum', 'A zoo'],
        answer: 'An apple orchard',
      },
      { id: 'q2', kind: 'tf', prompt: 'Danny ate his apple right away.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: "What did Mr. Pike's machine do?", answer: 'It washed the apples and sorted them by size.' },
      { id: 'q4', kind: 'open', prompt: 'Danny thought the trip was ruined at first. Why did he change his mind?' },
    ],
  },
  {
    id: 'flp-3-05',
    title: 'Why Earth Has Seasons',
    text: `Why is it hot in summer and cold in winter? Many people guess that Earth must be closer to the sun in summer. That sounds sensible, but it isn't the reason. In fact, Earth is closest to the sun in early January, which is the middle of winter in the United States.

The real reason for the seasons is a tilt. Earth spins like a top around an imaginary line called its axis. That line doesn't point straight up and down. Instead, Earth leans a little to one side, and it keeps leaning the same way all year as it travels around the sun.

For part of the year, the northern half of Earth is tipped toward the sun. Sunlight hits that half more directly, and the sun climbs high in the sky. Days are long, and the ground has more time to warm up. That's summer in the north.

Six months later, Earth is on the other side of the sun. Now the northern half is tipped away. Sunlight arrives at a low slant and spreads out over more ground, so it heats the land less. The days are short and chilly. That's winter.

Here's a surprising result: when it's winter in Canada, it's summer in Australia. The southern half of Earth is tipped toward the sun while the northern half is tipped away. Some kids in Australia go swimming at the beach in December!`,
    grade: '3',
    difficulty: 'intermediate',
    genre: 'informational',
    style: 'Earth and space science',
    topic: 'space',
    phonicsFocus: ['multisyllabic', 'vowel-teams'],
    vocabulary: ['sensible', 'tilt', 'imaginary', 'axis', 'directly', 'slant'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: "What causes Earth's seasons?",
        options: ['Earth gets closer to and farther from the sun', 'The tilt of Earth as it travels around the sun', 'The moon blocking sunlight', 'Clouds covering the sky'],
        answer: 'The tilt of Earth as it travels around the sun',
      },
      { id: 'q2', kind: 'tf', prompt: 'Earth is closest to the sun in early January.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Why is it warmer in summer?', answer: 'Sunlight hits more directly and the days are longer, so the ground has more time to warm up.' },
      { id: 'q4', kind: 'short', prompt: 'If it is July in the United States, what season is it in Australia?', answer: 'Winter.' },
      { id: 'q5', kind: 'open', prompt: 'Which season do you like best? How does the tilt of Earth help make it happen?' },
    ],
  },
  {
    id: 'flp-3-06',
    title: 'The Case of the Missing Whistle',
    text: `Coach Rita always wore a silver whistle on a blue string around her neck. So when she walked onto the soccer field on Thursday without it, the whole team noticed.

"Has anyone seen my whistle?" she asked. "I had it at the end of practice on Tuesday."

Amara decided to solve the mystery. She pulled a small notebook from her backpack and started asking questions. Jayden said he had seen the coach hang the whistle on the fence after practice. Marcus remembered that it had been windy that afternoon. Sofia said she had heard a strange, squeaky sound coming from the trees near the parking lot.

Amara walked slowly along the fence, looking at the ground. Nothing. Then she looked up. High in an oak tree, she spotted a messy nest made of twigs, string, and scraps of paper. Dangling from the edge was a piece of blue string.

"I think a crow borrowed your whistle," Amara announced. Crows are curious birds, she explained, and they sometimes pick up odd objects.

The school custodian brought a tall ladder, and Coach Rita climbed up to check. Sure enough, the silver whistle was tucked into the nest. Nobody knew if the crow had tried to blow it, but the team liked to imagine that it had.`,
    grade: '3',
    difficulty: 'developing',
    genre: 'fiction',
    style: 'Mystery',
    topic: 'sports',
    phonicsFocus: ['multisyllabic', 'r-controlled'],
    vocabulary: ['mystery', 'dangling', 'announced', 'custodian', 'objects'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Where did Jayden see the coach put her whistle?',
        options: ['In her bag', 'On the fence', 'In her car', 'Under the bench'],
        answer: 'On the fence',
      },
      { id: 'q2', kind: 'tf', prompt: 'It had been windy on the afternoon the whistle went missing.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What clue helped Amara find the whistle?', answer: 'She saw blue string dangling from a nest in the oak tree.' },
      { id: 'q4', kind: 'short', prompt: 'Why do you think Amara wrote in a notebook?', answer: 'To keep track of the clues people told her.' },
    ],
  },
  {
    id: 'flp-3-07',
    title: 'Racing the Mail: The Pony Express',
    text: `Before telephones or email, sending a letter across the United States could take weeks or even months. In 1860, a company came up with a faster idea: a relay of riders on speedy horses. It was called the Pony Express.

The route stretched almost two thousand miles, from St. Joseph, Missouri, to Sacramento, California. Along the way were stations where fresh horses waited. A rider would gallop to the next station, leap onto a new horse, and keep going. After many miles, he handed the mail to the next rider, who raced off on the next stretch of the trail.

Riders were usually young men who didn't weigh much, so the horses could run faster. The mail traveled in a leather cover that fit over the saddle. It had four pockets for letters. Riders crossed plains, deserts, rivers, and snowy mountain passes, in daylight and in darkness.

With all that teamwork, a letter could travel from Missouri to California in about ten days. People were amazed.

Yet the Pony Express lasted only about a year and a half. In 1861, workers finished a telegraph line that stretched across the country. Messages could now zip along the wire in minutes, and the riders were no longer needed.`,
    grade: '3',
    difficulty: 'advanced',
    genre: 'nonfiction',
    style: 'Historical informational',
    topic: 'history',
    phonicsFocus: ['multisyllabic', 'r-controlled'],
    vocabulary: ['relay', 'route', 'stations', 'gallop', 'telegraph'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Why did riders change horses at the stations?',
        options: ['To give the riders a rest', 'So a fresh horse could keep running fast', 'To pick up food', 'To sell the tired horses'],
        answer: 'So a fresh horse could keep running fast',
      },
      { id: 'q2', kind: 'tf', prompt: 'The Pony Express lasted for many years.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'How was the mail carried on the horse?', answer: 'In a leather cover with four pockets that fit over the saddle.' },
      { id: 'q4', kind: 'short', prompt: 'Why did the telegraph end the Pony Express?', answer: 'Messages could be sent in minutes, much faster than riders could carry them.' },
      { id: 'q5', kind: 'open', prompt: 'Would you have wanted to be a Pony Express rider? Why or why not?' },
    ],
  },
  {
    id: 'flp-3-08',
    title: 'Make Your Own Rain Gauge',
    text: `Weather scientists measure rain with a tool called a rain gauge. You can build a simple one at home with a few supplies and a grown-up's help.

You will need a clear plastic bottle with straight sides, scissors, a ruler, a permanent marker, and some small pebbles.

First, ask an adult to cut off the top third of the bottle. Turn that top piece upside down and set it inside the bottom part, like a funnel. Next, drop the pebbles into the bottom so the gauge won't tip over in the wind. Pour in just enough water to cover the pebbles. This line will be your zero mark. Then hold the ruler against the side and use the marker to draw a line at every centimeter above the zero mark.

Place your rain gauge outside in an open spot, away from trees and roofs. After each rainstorm, check how high the water has risen above zero. Write down the date and the amount in a weather journal. Remember to pour the water back down to the zero line after you record each rainfall.`,
    grade: '3',
    difficulty: 'beginning',
    genre: 'informational',
    style: 'How-to',
    topic: 'science',
    phonicsFocus: ['r-controlled', 'general'],
    vocabulary: ['measure', 'gauge', 'supplies', 'funnel', 'centimeter', 'journal'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Why do you put pebbles in the bottom of the bottle?',
        options: ['To make the water clean', "So the gauge won't tip over", 'To count the raindrops', 'To make it look nice'],
        answer: "So the gauge won't tip over",
      },
      { id: 'q2', kind: 'tf', prompt: 'You should put the rain gauge under a tree.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What should you do after you record each rainfall?', answer: 'Pour the water back down to the zero line.' },
      { id: 'q4', kind: 'short', prompt: 'Why do you think the bottle should have straight sides?', answer: 'So every centimeter holds the same amount of water and the measurement is fair.' },
    ],
  },
  {
    id: 'flp-3-09',
    title: 'Pickles Comes Home for the Weekend',
    text: `Kenji had waited all year for his turn. On Friday, Mr. Hassan handed him a wire cage with a sleepy brown hamster curled up in the corner. "Pickles is yours until Monday," he said. "Fresh water, a scoop of food each morning, and no surprises, please."

At home, Kenji set the cage on his dresser and read the care sheet three times. Pickles mostly slept. Kenji was disappointed. He had hoped for more excitement.

That night, he woke up to a strange squeaking noise. Kenji switched on his lamp. Pickles was running on his wheel as if he were in a race. Kenji remembered that hamsters are nocturnal, which means they sleep during the day and stay busy at night.

On Saturday, Kenji built a maze out of cardboard tubes and an old shoebox. He tucked a sunflower seed at the end of each path. Pickles sniffed his way through every tunnel until he found all the seeds.

On Monday morning, Kenji gave the cage back to Mr. Hassan. "No surprises?" his teacher asked.

"Just one," Kenji said. "Pickles is a night owl."`,
    grade: '3',
    difficulty: 'beginning',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'school',
    phonicsFocus: ['r-controlled', 'vowel-teams'],
    vocabulary: ['disappointed', 'excitement', 'nocturnal', 'maze', 'tucked'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Why was Pickles so sleepy during the day?',
        options: ['He was sick', 'Hamsters are nocturnal', 'He did not like Kenji', 'The cage was too cold'],
        answer: 'Hamsters are nocturnal',
      },
      { id: 'q2', kind: 'tf', prompt: 'Kenji built a maze out of cardboard tubes and a shoebox.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What did Kenji hide at the end of each path?', answer: 'A sunflower seed.' },
      { id: 'q4', kind: 'short', prompt: 'What did Kenji mean when he said Pickles is a night owl?', answer: 'Pickles stays awake and busy at night.' },
      { id: 'q5', kind: 'open', prompt: 'What would you build for a class pet? Why?' },
    ],
  },
  {
    id: 'flp-3-10',
    title: 'From Seed to Pumpkin',
    text: `A giant orange pumpkin starts as a flat white seed no bigger than your fingernail. Farmers usually plant pumpkin seeds in late spring, after the danger of frost has passed, because the young plants can't handle cold weather.

Within about a week, two small leaves poke out of the soil. Soon a long, twisting vine begins to grow. Pumpkin vines can spread across the ground for many feet, and their big, scratchy leaves shade the soil and help keep it moist.

By midsummer, bright yellow flowers bloom along the vine. Some flowers are male and some are female. Bees buzz from flower to flower, carrying yellow dust called pollen. When pollen reaches a female flower, a tiny green ball begins to swell at its base. That little ball is a baby pumpkin.

All summer long, the pumpkin grows bigger and heavier. The vine soaks up water and sunlight to feed it. Slowly, the green skin turns orange. By fall, the stem dries out and turns hard and brown. That's how farmers know the pumpkin is ready to be cut from the vine.`,
    grade: '3',
    difficulty: 'developing',
    genre: 'informational',
    style: 'Life cycle',
    topic: 'agriculture',
    phonicsFocus: ['r-controlled', 'vowel-teams'],
    vocabulary: ['frost', 'vine', 'moist', 'pollen', 'swell'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What carries pollen from flower to flower?',
        options: ['Wind', 'Bees', 'Farmers', 'Rain'],
        answer: 'Bees',
      },
      { id: 'q2', kind: 'tf', prompt: 'Pumpkin seeds are planted in the middle of winter.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'How do farmers know a pumpkin is ready to pick?', answer: 'The stem dries out and turns hard and brown.' },
      { id: 'q4', kind: 'short', prompt: 'Why do farmers wait until late spring to plant pumpkin seeds?', answer: 'Frost could hurt the young plants.' },
    ],
  },
  {
    id: 'flp-3-11',
    title: 'The Book Box on Maple Street',
    text: `When the old mailbox at the corner of Maple Street was finally replaced, Nadia's neighbor, Mrs. Kowalski, asked if anyone wanted the wooden post. Nadia had an idea before Mrs. Kowalski even finished the question.

"We could make a book box," Nadia said. "People could take a book or leave a book, for free."

Her dad helped her build a small wooden cabinet with a glass door to keep out the rain. Nadia painted it sky blue and added a sign in careful purple letters: TAKE ONE, SHARE ONE. Then she filled the shelves with six of her own books, including two she had read so many times the covers were falling off.

For the first few days, nothing happened. Nadia checked the box every afternoon after school. The same six books sat there, looking lonely. She began to wonder if anyone would care. Her little brother, Omar, said maybe people were just shy.

On Saturday morning, she opened the little door and gasped. Two of her books were gone. In their place were a cookbook, a book of crossword puzzles, and a picture book about trains. Someone had tucked a note inside the cover of the picture book. It said, "My son can't stop reading this one. We hope another kid enjoys it too."

By the end of the month, the shelves were so crowded that Nadia's dad had to build a second box.`,
    grade: '3',
    difficulty: 'developing',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'community',
    phonicsFocus: ['multisyllabic', 'r-controlled'],
    vocabulary: ['replaced', 'cabinet', 'careful', 'lonely', 'crowded'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What did Nadia make with the old wooden post?',
        options: ['A birdhouse', 'A book box', 'A new mailbox', 'A bench'],
        answer: 'A book box',
      },
      { id: 'q2', kind: 'tf', prompt: 'People started using the book box on the very first day.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'Why did the book box have a glass door?', answer: 'To keep out the rain.' },
      { id: 'q4', kind: 'short', prompt: "Why did Nadia's dad have to build a second box?", answer: 'So many people shared books that the first box got too full.' },
      { id: 'q5', kind: 'open', prompt: 'If there were a book box on your street, which book would you share? Why?' },
    ],
  },
  {
    id: 'flp-3-12',
    title: 'How Water Carves a Cave',
    text: `Deep underground, some caves stretch for miles through solid rock. Most of these caves were not dug by animals or people. They were made, very slowly, by water.

Many caves form in a kind of rock called limestone. As rain falls and soaks into the soil, it picks up a gas and becomes a very weak acid. It isn't strong enough to hurt your skin, but over a long time it can dissolve limestone, the way warm water dissolves a sugar cube.

The rainwater seeps down through tiny cracks in the ground. Little by little, it eats away the rock and widens the cracks. After thousands and thousands of years, a crack can become a tunnel, and a tunnel can become a huge underground room.

Inside a cave, water keeps on working. When a drop hangs from the ceiling, it leaves behind a tiny bit of mineral. Drop after drop, these bits build a stony icicle called a stalactite. Where the drops land on the floor, a stalagmite grows upward. Sometimes the two meet and form a column.

These shapes grow so slowly that a person could visit the same cave as a child and again as a grandparent and see almost no change. That's one reason cave visitors are asked never to touch them.`,
    grade: '3',
    difficulty: 'advanced',
    genre: 'informational',
    style: 'Earth science',
    topic: 'nature',
    phonicsFocus: ['multisyllabic', 'vowel-teams'],
    vocabulary: ['limestone', 'dissolve', 'seeps', 'mineral', 'stalactite', 'column'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What kind of rock do many caves form in?',
        options: ['Granite', 'Limestone', 'Sandstone', 'Slate'],
        answer: 'Limestone',
      },
      { id: 'q2', kind: 'tf', prompt: 'A stalagmite grows up from the cave floor.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'How does rainwater make a cave?', answer: 'It seeps into cracks and slowly dissolves the limestone, making the cracks wider.' },
      { id: 'q4', kind: 'short', prompt: 'Why do you think visitors are asked not to touch cave shapes?', answer: 'They grow so slowly that any damage would take a very long time to fix.' },
    ],
  },
  {
    id: 'flp-3-13',
    title: 'Cleanup Day at Willow Creek',
    text: `The creek behind Westfield Park used to be Ezra's favorite place to skip stones. But this spring, something was wrong. Plastic bags were snagged on the roots along the bank. Cans glinted in the mud. A shopping cart lay tipped on its side in the shallow water.

"Somebody should clean this up," said his cousin Hana.

Ezra turned a flat stone over in his hand. "Maybe somebody is us."

That night they made a plan. Hana designed a flyer, and Ezra's mom called the city parks office to ask for permission. The parks office agreed to lend them gloves, trash grabbers, and a stack of heavy bags. They even promised to send a truck to haul everything away.

On cleanup day, Ezra worried that nobody would show up. By nine o'clock, though, twenty-three people were gathered by the bridge, including two of his teachers and the man who ran the bakery across the street. They spread out along the creek and worked all morning. Hana kept a tally of what they collected: fourteen bags of trash, forty-one cans, one rusty bicycle wheel, and the shopping cart, which took four people to drag out of the mud.

When the truck drove off, Ezra walked down to the water. It was quiet and clear. He picked up a flat stone and sent it skipping across the creek. Five hops.`,
    grade: '3',
    difficulty: 'intermediate',
    genre: 'fiction',
    style: 'Problem and solution',
    topic: 'environment',
    phonicsFocus: ['multisyllabic', 'r-controlled'],
    vocabulary: ['snagged', 'glinted', 'permission', 'haul', 'tally', 'collected'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: "Who did Ezra's mom call for help?",
        options: ['The school', 'The city parks office', 'The bakery', 'A newspaper'],
        answer: 'The city parks office',
      },
      { id: 'q2', kind: 'tf', prompt: 'Only Ezra and Hana came to cleanup day.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What did the parks office lend them?', answer: 'Gloves, trash grabbers, and heavy bags.' },
      { id: 'q4', kind: 'short', prompt: 'What did Ezra mean when he said, "Maybe somebody is us"?', answer: 'He meant that he and Hana could be the ones to clean up the creek.' },
      { id: 'q5', kind: 'open', prompt: 'How do you think Ezra felt when he skipped the stone at the end? Why?' },
    ],
  },
  {
    id: 'flp-3-14',
    title: 'Camels: Made for the Desert',
    text: `Imagine walking for days across hot sand with no stream or pond in sight. For a camel, that's an ordinary trip. Camels have lived in deserts for thousands of years, and their bodies are built for it.

Many people think a camel's hump is full of water. It is actually full of fat. When food is hard to find, a camel's body can use that fat for energy. A camel that has gone a long time without eating may have a floppy, droopy hump.

Camels can go many days without a drink. When they finally reach water, they can gulp down an enormous amount in just a few minutes. Their bodies are also good at saving water. They sweat very little, even on scorching days.

A camel's face is ready for sandstorms. It has two rows of long eyelashes that keep blowing sand out of its eyes. It can close its nostrils tight, so sand can't get up its nose. Its tough lips let it chew thorny desert plants that other animals avoid.

Even a camel's feet are special. They are wide and padded, so they spread out on soft sand instead of sinking. For centuries, people have counted on camels to carry heavy loads across the desert.`,
    grade: '3',
    difficulty: 'intermediate',
    genre: 'informational',
    style: 'Animal science',
    topic: 'animals',
    phonicsFocus: ['multisyllabic', 'r-controlled'],
    vocabulary: ['ordinary', 'enormous', 'scorching', 'nostrils', 'thorny', 'padded'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: "What is inside a camel's hump?",
        options: ['Water', 'Fat', 'Sand', 'Air'],
        answer: 'Fat',
      },
      { id: 'q2', kind: 'tf', prompt: 'Camels have two rows of eyelashes.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: "How do a camel's feet help it walk on sand?", answer: 'They are wide and padded, so they spread out instead of sinking.' },
      { id: 'q4', kind: 'short', prompt: "Why might a camel's hump look droopy?", answer: 'The camel has used up some of its fat after a long time without food.' },
      { id: 'q5', kind: 'open', prompt: 'Which camel body part do you think is most useful in the desert? Explain.' },
    ],
  },
  {
    id: 'flp-3-15',
    title: 'Two Left Sneakers',
    text: `Ruby was running late. Her alarm clock had not gone off, her toast was burned, and the bus would be at the corner in four minutes. She grabbed her backpack, shoved her feet into a pair of sneakers by the door, and dashed outside.

As she hurried down the sidewalk, something felt odd. Her right foot was squished, and she kept wobbling to one side. Ruby looked down. She was wearing two left sneakers. One was her own purple sneaker with green laces. The other was her big sister's white sneaker with silver stars. Neither of them belonged on her right foot.

Ruby groaned. There was no time to run back home. She climbed on the bus and tucked her feet under the seat, hoping nobody would notice.

Everybody noticed. By morning recess, half of the third grade knew about Ruby's shoes. But instead of laughing, her friend Theo looked down at his own feet and frowned. "That's not fair," he said. "Yours are way more interesting than mine."

The next day, Theo showed up wearing one red boot and one blue slipper. By Friday, a dozen kids were wearing shoes that didn't match. Their teacher, Mrs. Abbott, declared it Mixed-Up Shoe Day and wore one shiny dress shoe and one fuzzy rain boot.

That night, Ruby set two alarm clocks, just in case.`,
    grade: '3',
    difficulty: 'beginning',
    genre: 'fiction',
    style: 'Humorous fiction',
    topic: 'everyday',
    phonicsFocus: ['r-controlled', 'vowel-teams'],
    vocabulary: ['wobbling', 'squished', 'belonged', 'interesting', 'dozen', 'declared'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Why was Ruby wearing two left sneakers?',
        options: ['It was a special school day', "She was in a hurry and didn't look", 'Her sister played a trick on her', 'She liked how they looked'],
        answer: "She was in a hurry and didn't look",
      },
      { id: 'q2', kind: 'tf', prompt: "Theo laughed at Ruby's shoes.", answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What did Mrs. Abbott wear on Mixed-Up Shoe Day?', answer: 'One shiny dress shoe and one fuzzy rain boot.' },
      { id: 'q4', kind: 'short', prompt: 'Why did Ruby tuck her feet under the seat?', answer: 'She was embarrassed and hoped nobody would see her shoes.' },
      { id: 'q5', kind: 'open', prompt: 'Why do you think Ruby set two alarm clocks at the end?' },
    ],
  },
  {
    id: 'flp-3-16',
    title: 'Louis Braille and the Six Dots',
    text: `Louis Braille was born in a small village in France in 1809. His father made saddles and harnesses for horses. When Louis was three, he hurt his eye while playing in his father's workshop. An infection spread to both eyes, and by the time he was five, he was completely blind.

Louis was bright and eager to learn. When he was ten, he went to a special school for blind children in Paris. The school had a few books with large raised letters that students could feel with their fingers. The books were huge and heavy, and reading them was painfully slow. There were not many of them, either.

One day, a former army officer named Charles Barbier visited the school. He showed the students a code of raised dots. It is often said to have been made for soldiers to read in the dark without a light. Louis was excited, but the code was complicated and hard to use.

Louis spent the next few years working on a better system. By the time he was about fifteen, he had invented a code that used just six dots arranged in two columns. Each letter had its own pattern, and a single fingertip could feel a whole letter at once.

Louis later became a teacher at the same school. His system did not catch on right away, but today people all over the world read braille. You can find it in books, on elevator buttons, and on signs.`,
    grade: '3',
    difficulty: 'advanced',
    genre: 'nonfiction',
    style: 'Biography-style informational',
    topic: 'history',
    phonicsFocus: ['multisyllabic'],
    vocabulary: ['harnesses', 'infection', 'eager', 'complicated', 'invented', 'arranged'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'Why were the raised-letter books at the school hard to use?',
        options: ['They were written in another language', 'They were huge, heavy, and slow to read', 'They had no pictures', 'They were kept locked away'],
        answer: 'They were huge, heavy, and slow to read',
      },
      { id: 'q2', kind: 'tf', prompt: "Louis Braille's code uses six dots.", answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Where did Louis get the idea for a code made of dots?', answer: 'From the raised-dot code Charles Barbier showed the students.' },
      { id: 'q4', kind: 'short', prompt: 'Why was it helpful that one fingertip could feel a whole letter at once?', answer: 'It made reading much faster.' },
      { id: 'q5', kind: 'open', prompt: 'Where have you seen braille? Why do you think it was placed there?' },
    ],
  },
  {
    id: 'flp-3-17',
    title: 'How a Snowflake Grows',
    text: `Every snowflake begins high in a cloud, where the air is far below freezing. A cloud is made of billions of tiny water droplets. When the air is cold enough, some droplets freeze onto specks of dust or pollen floating in the air. That frozen speck becomes the center of a new ice crystal.

As the crystal drifts through the cloud, more water vapor freezes onto it. Because of the way water freezes, the crystal grows with six sides or six arms.

The shape of a snowflake depends on the temperature and the amount of water in the air around it. Some flakes grow into flat six-sided plates. Others grow long, feathery arms. As each flake tumbles through the cloud, it passes through different air, so it grows in its own way. That is why people say no two snowflakes are exactly alike.

When the crystals grow heavy enough, they fall from the cloud. If the air near the ground stays cold, they land as snow. Next time it snows, catch a few flakes on a dark mitten and look closely before they melt.`,
    grade: '3',
    difficulty: 'developing',
    genre: 'informational',
    style: 'Weather science',
    topic: 'weather',
    phonicsFocus: ['vowel-teams', 'multisyllabic'],
    vocabulary: ['freezing', 'droplets', 'crystal', 'vapor', 'temperature', 'tumbles'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What is at the center of a new ice crystal?',
        options: ['A raindrop', 'A speck of dust or pollen', 'A tiny stone', 'A bubble of air'],
        answer: 'A speck of dust or pollen',
      },
      { id: 'q2', kind: 'tf', prompt: 'Snowflakes usually grow with six sides or six arms.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Why are snowflakes different from each other?', answer: 'Each one passes through slightly different air, so it grows in its own way.' },
      { id: 'q4', kind: 'short', prompt: 'Why is a dark mitten a good place to look at snowflakes?', answer: 'The white flakes are easier to see against a dark color.' },
    ],
  },
  {
    id: 'flp-3-18',
    title: "Fixing Up Mom's Old Bicycle",
    text: `In the back of the garage, behind the lawn mower and a stack of flowerpots, Zoe found an old green bicycle covered in dust. "Was this yours?" she asked her mom.

Her mom smiled. "I rode that bike to school every day when I was your age. The tires are flat, and the chain is probably rusty. But I bet we could fix it."

They spread an old sheet on the driveway and got to work. First, they pumped air into the tires. The front tire stayed firm, but the back tire hissed and went flat again. Mom showed Zoe how to dunk the tube in a bucket of water. A thin stream of bubbles rose from one spot. "There's our leak," Mom said. They dried the tube, scuffed the spot with sandpaper, spread on a little glue, and pressed on a rubber patch.

Next, Zoe scrubbed the chain with an old toothbrush until the brown crust came off. She dripped a little oil onto each link and turned the pedals backward to spread it around. The chain began to click smoothly.

Finally, Mom lowered the seat and tightened the brakes. Zoe climbed on and pushed off down the driveway. The bike squeaked a little, but it rolled straight and fast. When she circled back, her mom was grinning. "It still rides better than it looks," she said.`,
    grade: '3',
    difficulty: 'intermediate',
    genre: 'fiction',
    style: 'Realistic fiction',
    topic: 'transportation',
    phonicsFocus: ['r-controlled', 'vowel-teams'],
    vocabulary: ['firm', 'scuffed', 'patch', 'crust', 'smoothly', 'tightened'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'How did Zoe and her mom find the hole in the tire tube?',
        options: ['They listened for a whistle', 'They dunked it in water and looked for bubbles', 'They filled it with sand', 'They shined a flashlight on it'],
        answer: 'They dunked it in water and looked for bubbles',
      },
      { id: 'q2', kind: 'tf', prompt: 'The front tire had a leak.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What did Zoe use to clean the chain?', answer: 'An old toothbrush.' },
      { id: 'q4', kind: 'open', prompt: 'Why do you think Mom was grinning at the end of the story?' },
    ],
  },
  {
    id: 'flp-3-19',
    title: "Soccer: The World's Favorite Game",
    text: `If you traveled around the world with a ball, you could find someone to play soccer with in almost every country. More people play and watch soccer than any other sport on Earth.

In most countries, the game is called football. That name makes sense, because players move the ball mostly with their feet. During play, only the goalkeeper is allowed to touch the ball with their hands, and only inside a box in front of their own goal. The one exception is a throw-in, when a player throws the ball back onto the field after it goes out of bounds. Everyone else must kick, pass, or dribble the ball, or bounce it off their head, chest, or knees.

One reason soccer is so popular is that it's simple to start. You don't need much equipment. Kids in cities, villages, and farm towns play in parks, streets, schoolyards, and dusty fields.

Every four years, teams from countries all over the world compete in a giant tournament called the World Cup. Millions of fans watch, and whole cities celebrate when their team wins a big match.

You don't need a stadium to enjoy the game. All you need is a ball, some open space, and a few friends.`,
    grade: '3',
    difficulty: 'beginning',
    genre: 'informational',
    style: 'Sports',
    topic: 'sports',
    phonicsFocus: ['multisyllabic', 'general'],
    vocabulary: ['goalkeeper', 'dribble', 'popular', 'equipment', 'compete', 'tournament'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What is soccer called in most countries?',
        options: ['Kickball', 'Football', 'Handball', 'Goal ball'],
        answer: 'Football',
      },
      { id: 'q2', kind: 'tf', prompt: 'During play, every player on a soccer team may touch the ball with their hands.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'Why is soccer easy to start playing?', answer: 'You do not need much equipment, just a ball and some open space.' },
      { id: 'q4', kind: 'short', prompt: 'How often is the World Cup held?', answer: 'Every four years.' },
    ],
  },
  {
    id: 'flp-3-20',
    title: 'A Night Under the Meteor Shower',
    text: `Aunt Bea woke Malik and his sister Imani at two o'clock in the morning. "Grab your blankets," she whispered. "The show is about to start."

They tiptoed out to the backyard and spread a quilt on the cool grass. Aunt Bea had turned off every light in the house, and the sky was darker than Malik had ever seen it. Thousands of stars glittered overhead.

"What are we looking for?" Imani asked with a yawn.

"Shooting stars," said Aunt Bea. "But here's a secret. They aren't really stars at all. Every year, Earth passes through a trail of dust and tiny bits of rock left behind by a comet. When those pieces zoom into our air, they heat up and glow. Most are no bigger than a grain of sand."

For a long time, nothing happened. Malik's eyes began to close. Then a bright streak of light flashed across the sky and disappeared. "Did you see that?" he shouted, suddenly wide awake.

Over the next hour, they counted twenty-seven meteors. Some were faint, quick flickers. One was so bright that it left a glowing trail that lingered for a moment. Imani made a wish on each one until she ran out of wishes and started making them up for her brother.

At last, the sky began to turn pale in the east. Malik yawned. "Can we do this again next year?"

"Same time, same comet," said Aunt Bea.`,
    grade: '3',
    difficulty: 'advanced',
    genre: 'fiction',
    style: 'Realistic fiction with science facts',
    topic: 'space',
    phonicsFocus: ['vowel-teams', 'diphthongs'],
    vocabulary: ['glittered', 'comet', 'streak', 'meteors', 'faint', 'lingered'],
    questions: [
      {
        id: 'q1',
        kind: 'mc',
        prompt: 'What are shooting stars really?',
        options: ['Stars falling from the sky', 'Bits of dust and rock that glow as they zoom into our air', 'Airplanes flying at night', 'Fireflies high in the sky'],
        answer: 'Bits of dust and rock that glow as they zoom into our air',
      },
      { id: 'q2', kind: 'tf', prompt: 'Most meteors are as big as a car.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'Why did Aunt Bea turn off every light in the house?', answer: 'So the sky would be darker and they could see the meteors better.' },
      { id: 'q4', kind: 'short', prompt: 'Why did Aunt Bea say, "Same time, same comet"?', answer: "Earth passes through the comet's trail at the same time every year." },
    ],
  },
];
