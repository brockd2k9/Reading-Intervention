import type { PassageSource } from '../types';

export const GRADE_5: PassageSource[] = [
  {
    id: 'flp-5-01',
    title: 'Saturday Shift at the Tool Library',
    text: `Most people have never heard of a tool library, so I usually have to explain it twice. It works like a regular library, except instead of borrowing books, you borrow ladders, drills, hedge clippers and even a machine that makes popcorn. My aunt Rosa volunteers there every Saturday, and this year she finally let me come along.

My first job was checking returns. When someone brought back a tool, I had to make sure every piece was in the case. That sounds simple, but a socket set can have forty pieces, and they all look nearly identical. I lined them up on the counter like soldiers and counted twice.

Around noon, a man named Mr. Okafor came in looking worried. His kitchen sink was leaking, and he had already tried tightening everything he could reach. Aunt Rosa handed him a strange tool with a long handle and jaws on the end.

"It's a basin wrench," she explained. "It reaches up behind the sink where your hand can't fit."

Mr. Okafor looked at it suspiciously, but he signed the form and left. An hour later he called to say the leak had stopped. Aunt Rosa grinned and wrote the wrench's name on our whiteboard under the heading "Heroes of the Week."

Before we locked up, I wiped down the returned tools and oiled the hinges on the garden shears. My hands smelled like machine oil all the way home. I didn't mind. I kept thinking about how one wrench, shared by a whole neighborhood, could fix dozens of sinks that would otherwise keep dripping.`,
    grade: '5',
    difficulty: 'beginning',
    genre: 'fiction',
    style: 'Realistic fiction, first person',
    topic: 'community',
    phonicsFocus: ['multisyllabic', 'general'],
    vocabulary: ['volunteers', 'identical', 'suspiciously', 'neighborhood', 'heading'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What is the main idea of the passage?', options: ['A tool library lets a neighborhood share useful tools.', 'Mr. Okafor learns to fix his own car.', 'Aunt Rosa wants to open a hardware store.', 'The narrator loses part of a socket set.'], answer: 'A tool library lets a neighborhood share useful tools.' },
      { id: 'q2', kind: 'tf', prompt: 'The narrator counted the socket set pieces only once.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What does the word "identical" mean in the second paragraph?', answer: 'Exactly alike, or the same.' },
      { id: 'q4', kind: 'short', prompt: 'Why did Aunt Rosa write the wrench\'s name on the whiteboard?', answer: 'Because it helped Mr. Okafor fix his leaking sink.' },
      { id: 'q5', kind: 'open', prompt: 'What other things could a neighborhood share instead of everyone buying their own? Explain your thinking.' },
    ],
  },
  {
    id: 'flp-5-02',
    title: 'The Ditch That Connected a Nation',
    text: `In the early 1800s, moving goods across the United States was slow and expensive. Roads were often little more than muddy paths, and a wagon loaded with flour or lumber might take weeks to travel a few hundred miles. Farmers in the growing western regions had plenty to sell, but getting their crops to eastern cities was a serious problem.

The governor of New York, DeWitt Clinton, supported a bold solution: dig a canal across the state. The canal would link the Hudson River near Albany to Lake Erie at Buffalo. Many people thought the idea was ridiculous. Some even mocked the project by calling it "Clinton's Ditch."

Construction began in 1817. Workers used shovels, wheelbarrows and teams of horses to carve the channel through forests and swamps. Many of the laborers were immigrants, including large numbers from Ireland, who worked long days for low pay. Because the land rose and fell along the route, engineers designed a series of locks. A lock is a chamber with gates at each end. When a boat enters, the water level inside is raised or lowered until it matches the next section of the canal, lifting the boat like an elevator made of water.

The Erie Canal opened in 1825. Boats did not have engines. Instead, mules and horses walked along a path beside the water, called a towpath, pulling the boats with long ropes.

The results were remarkable. Shipping costs dropped sharply, and travel time shrank from weeks to days. New York City became one of the busiest ports in the world, and towns sprang up along the canal's banks. The "ditch" that people had laughed at turned out to be one of the most important transportation projects in the young nation's history.`,
    grade: '5',
    difficulty: 'intermediate',
    genre: 'informational',
    style: 'Historical informational',
    topic: 'history',
    phonicsFocus: ['multisyllabic'],
    vocabulary: ['regions', 'ridiculous', 'construction', 'chamber', 'remarkable', 'transportation'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Which two places did the Erie Canal connect?', options: ['The Hudson River and Lake Erie', 'New York City and Boston', 'Lake Erie and the Mississippi River', 'Albany and Philadelphia'], answer: 'The Hudson River and Lake Erie' },
      { id: 'q2', kind: 'tf', prompt: 'Boats on the Erie Canal were pulled by animals walking on a towpath.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Explain in your own words how a lock helps a boat.', answer: 'The water in the chamber is raised or lowered so the boat can move to a higher or lower section of the canal.' },
      { id: 'q4', kind: 'short', prompt: 'Why do you think some people called the canal "Clinton\'s Ditch"?', answer: 'They thought the idea was foolish and were making fun of the governor who supported it.' },
      { id: 'q5', kind: 'open', prompt: 'How did the canal change life for farmers in the West? Use details from the passage.' },
    ],
  },
  {
    id: 'flp-5-03',
    title: 'Dr. Laennec and the Listening Tube',
    text: `Visit a doctor today and you will probably feel the cold metal circle of a stethoscope pressed against your chest. This simple instrument lets a doctor hear your heart beating and air moving in and out of your lungs. It seems like something doctors have always carried, but it was invented just over two hundred years ago, by a French physician named René Laennec.

In the early 1800s, doctors had few ways to find out what was happening inside a patient's body. One method was to press an ear directly against the patient's chest and listen. This was awkward and uncomfortable for everyone, and it did not always work well. Sounds could be muffled, especially if the patient was large or the room was noisy.

In 1816, Laennec was examining a young woman at a hospital in Paris who seemed to have a heart problem. Pressing his ear to her chest did not seem appropriate. Laennec later wrote that he remembered children playing with a long piece of wood, with one child tapping on one end while another listened at the other. Sound traveled clearly through the solid wood.

He rolled a stack of paper into a tight tube, placed one end on the patient's chest and put his ear to the other end. To his delight, the heartbeat sounded louder and clearer than it ever had before.

Laennec spent the next few years experimenting with tubes of different materials and sizes, finally settling on a hollow wooden cylinder. He named his invention the stethoscope, from Greek words meaning "chest" and "to examine." He also carefully recorded the sounds made by healthy and diseased lungs and hearts, and in 1819 he published a book describing what he had learned.

Other doctors soon adopted the instrument, and it spread to hospitals across Europe. Over time, inventors added flexible tubes and two earpieces, creating the design used today. The idea, however, began with a rolled-up sheet of paper.`,
    grade: '5',
    difficulty: 'advanced',
    genre: 'nonfiction',
    style: 'Historical informational (invention)',
    topic: 'history',
    phonicsFocus: ['multisyllabic'],
    vocabulary: ['instrument', 'physician', 'muffled', 'appropriate', 'cylinder', 'adopted'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What gave Laennec the idea for the stethoscope?', options: ['Remembering children sending sounds through a long piece of wood', 'Reading about a machine in another country', 'Hearing music in a concert hall', 'Watching a doctor use a metal tube'], answer: 'Remembering children sending sounds through a long piece of wood' },
      { id: 'q2', kind: 'tf', prompt: 'Laennec\'s first listening tube was made of rolled paper.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Why was pressing an ear to a patient\'s chest a poor way to listen?', answer: 'It was awkward and uncomfortable, and sounds were often muffled.' },
      { id: 'q4', kind: 'short', prompt: 'What does "muffled" mean in the second paragraph?', answer: 'Quiet and hard to hear clearly.' },
      { id: 'q5', kind: 'open', prompt: 'How did Laennec use something he remembered to solve a problem? Have you ever solved a problem this way?' },
    ],
  },
  {
    id: 'flp-5-04',
    title: 'The Volcano That Refused to Erupt',
    text: `Our science fair project was supposed to be simple. Dev and I would build a model volcano, pour in baking soda and vinegar, and watch foam bubble over the top. Teachers love it. Judges smile. Everybody wins.

"Maybe too simple," Dev said on Monday. "Everyone does the volcano. We need a twist."

His twist was to make the volcano enormous. We spent three afternoons in his garage building a mountain out of chicken wire, newspaper and paste. By Thursday it was taller than his little sister and weighed about as much as a refrigerator. We painted it brown and gray, added green moss made from sponges, and named it Mount Disaster, which turned out to be a prediction.

On Friday morning, Dev's dad drove the volcano to school in the back of his truck. It barely fit through the gym doors. Students gathered around as we set it on our table, and I noticed Ms. Harlow, the principal, raising her eyebrows.

When the judges arrived, I poured in the baking soda. Dev added the vinegar with a dramatic flourish. We waited for the eruption.

Nothing happened. A faint fizz drifted up from somewhere deep inside the mountain, like a soda that had been left open overnight. Someone in the crowd coughed.

Dev peered into the crater. "I think the tube is too wide," he whispered. "The reaction is spreading out instead of shooting up."

One of the judges, a woman with paint on her sleeves, leaned forward. "Interesting," she said. "So what would you change?"

We spent five minutes explaining pressure, volume and narrow openings. She took notes the whole time.

We won second place. The ribbon said "Best Scientific Reasoning." Mount Disaster now lives in Dev's garage, where it occasionally scares the cat.`,
    grade: '5',
    difficulty: 'developing',
    genre: 'fiction',
    style: 'Humorous realistic fiction',
    topic: 'school',
    phonicsFocus: ['multisyllabic', 'general'],
    vocabulary: ['enormous', 'prediction', 'dramatic', 'flourish', 'reaction', 'reasoning'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Why did the volcano fail to erupt, according to Dev?', options: ['The tube was too wide.', 'They forgot the vinegar.', 'The paint was still wet.', 'The judges arrived too early.'], answer: 'The tube was too wide.' },
      { id: 'q2', kind: 'tf', prompt: 'The narrator and Dev won first place.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'Why does the narrator say the name Mount Disaster "turned out to be a prediction"?', answer: 'Because the volcano did not work during the fair, so it really was a disaster.' },
      { id: 'q4', kind: 'short', prompt: 'Why do you think the judges gave them a ribbon even though the volcano did not erupt?', answer: 'They explained the science clearly and showed they understood what went wrong.' },
      { id: 'q5', kind: 'open', prompt: 'Have you ever learned something from a mistake? Describe what happened.' },
    ],
  },
  {
    id: 'flp-5-05',
    title: 'How Hailstones Grow',
    text: `On a hot summer afternoon, it can seem impossible that chunks of ice might fall from the sky. Yet hail forms most often during warm weather, inside powerful thunderstorms. To understand why, you need to know what is happening high above the ground.

A thunderstorm cloud can stretch miles into the atmosphere. Near the top, temperatures are far below freezing, even in July. Strong currents of rising air, called updrafts, carry drops of water upward into this frigid zone. There, the drops freeze into tiny pellets of ice.

As a pellet falls, it collides with droplets of water that are colder than freezing but have not yet turned to ice. These supercooled droplets freeze onto the pellet's surface, adding a new layer. Then another updraft may catch the pellet and carry it back up. Each trip up and down adds more ice, the way a snowball grows larger as you roll it through snow.

Eventually the hailstone becomes too heavy for the updraft to support, and it drops to the ground. The stronger the updraft, the longer a hailstone can stay aloft, and the larger it can become. Most hail is about the size of a pea, but severe storms can produce stones as big as baseballs.

If you ever find a large hailstone, carefully slice it in half. You may see rings inside, similar to the rings of a tree. Each ring is a record of one layer the stone collected during its journey through the storm.`,
    grade: '5',
    difficulty: 'developing',
    genre: 'informational',
    style: 'Cause-and-effect explanation',
    topic: 'weather',
    phonicsFocus: ['multisyllabic'],
    vocabulary: ['atmosphere', 'updrafts', 'frigid', 'collides', 'aloft', 'severe'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What causes a hailstone to grow larger?', options: ['It moves up and down through the cloud, collecting layers of ice.', 'It melts and refreezes on the ground.', 'It joins with snowflakes near the ground.', 'It is struck by lightning.'], answer: 'It moves up and down through the cloud, collecting layers of ice.' },
      { id: 'q2', kind: 'tf', prompt: 'Hail forms most often during cold winter weather.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What does the word "aloft" mean in the fourth paragraph?', answer: 'Up in the air.' },
      { id: 'q4', kind: 'short', prompt: 'What do the rings inside a hailstone show?', answer: 'The layers of ice the hailstone collected as it traveled through the storm.' },
      { id: 'q5', kind: 'open', prompt: 'The author compares a hailstone to a snowball. Is this a helpful comparison? Explain.' },
    ],
  },
  {
    id: 'flp-5-06',
    title: 'The Arctic Tern: Chasing Endless Summer',
    text: `The arctic tern is a slim gray and white seabird with a black cap and a bright red beak. It weighs only about as much as a deck of cards. Yet this small bird makes the longest yearly migration of any animal known to scientists.

Arctic terns raise their chicks during the short northern summer, nesting on rocky shores and islands near the Arctic. When summer ends, they do not simply fly a little way south to escape the cold. Instead, they travel all the way to the waters around Antarctica, at the opposite end of the planet, where summer is just beginning. Months later, they make the trip back north again.

Because of this pattern, arctic terns experience two summers every year. They probably see more daylight than any other creature on Earth.

For a long time, scientists could only guess at the exact routes the birds followed. Then researchers attached tiny tracking devices to some terns. The results were surprising. The birds did not fly in a straight line. They zigzagged across the ocean, following wind patterns that helped carry them along. Their round trips covered tens of thousands of miles. Because arctic terns can live for thirty years or more, a single bird may travel a distance over its lifetime that would equal several trips to the moon and back.

Terns find their food at sea. A hunting tern hovers above the water, flapping rapidly, then plunges headfirst to snatch a small fish near the surface.

During nesting season, arctic terns are fierce defenders. If a person or a hungry fox wanders too close to a nest, the adults will swoop down, screech loudly and even peck at the head of the intruder. For such a delicate bird, the arctic tern is remarkably tough.`,
    grade: '5',
    difficulty: 'intermediate',
    genre: 'informational',
    style: 'Informational article',
    topic: 'animals',
    phonicsFocus: ['multisyllabic'],
    vocabulary: ['migration', 'opposite', 'experience', 'devices', 'intruder', 'delicate'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Why do arctic terns experience two summers each year?', options: ['They fly between the Arctic and Antarctica as the seasons change.', 'They live near the equator all year.', 'They sleep through every winter.', 'They follow fishing boats south.'], answer: 'They fly between the Arctic and Antarctica as the seasons change.' },
      { id: 'q2', kind: 'tf', prompt: 'Tracking showed that arctic terns fly in a straight line.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'How does an arctic tern catch its food?', answer: 'It hovers over the water and then plunges headfirst to grab a small fish.' },
      { id: 'q4', kind: 'short', prompt: 'What does "intruder" mean in the last paragraph?', answer: 'Someone or something that goes where it is not welcome.' },
      { id: 'q5', kind: 'open', prompt: 'The author says the arctic tern is "remarkably tough." Do you agree? Use details from the passage.' },
    ],
  },
  {
    id: 'flp-5-07',
    title: 'The Envelope of Bean Seeds',
    text: `Every spring, Grandpa Tomas opens a drawer in his kitchen and pulls out a stack of paper envelopes. Each one is labeled in his careful handwriting: "Pole Beans, 1998." "Yellow Squash, 2011." "Hot Peppers from Lupe." The drawer is his seed bank, and this year he decided I was old enough to help.

"These beans came from my mother's garden," he told me, holding up an envelope so faded it was almost transparent. "And her seeds came from her father's garden. They have been grown, saved and planted again for more than seventy years."

I asked why he didn't just buy seeds at the store like everyone else.

"Because these beans know this place," he said. "Every year, I save seeds from the strongest plants. The ones that survived the dry summers and the early frosts. Little by little, the beans have adapted to our soil and our weather."

We planted them along the fence, pushing each seed into the dirt with one finger. All summer I watered them and watched them climb the strings Grandpa had tied. By August, the vines were taller than both of us and heavy with purple-speckled pods.

At the end of the season, Grandpa showed me how to let some pods dry on the vine until they rattled. We shelled them at the kitchen table and spread the beans on a towel. He chose the plumpest ones and handed me a fresh envelope and a pen.

I wrote the label myself: "Pole Beans. Saved by Grandpa Tomas and Elena." Then I slid it into the drawer, right next to the faded one.`,
    grade: '5',
    difficulty: 'beginning',
    genre: 'narrative',
    style: 'Realistic fiction, first person',
    topic: 'agriculture',
    phonicsFocus: ['general', 'multisyllabic'],
    vocabulary: ['labeled', 'transparent', 'survived', 'adapted', 'plumpest'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Why does Grandpa Tomas save seeds instead of buying them?', options: ['His seeds have adapted to the local soil and weather.', 'The store does not sell beans.', 'Saved seeds grow faster than any other seeds.', 'He wants to sell them to neighbors.'], answer: 'His seeds have adapted to the local soil and weather.' },
      { id: 'q2', kind: 'tf', prompt: 'Grandpa saves seeds from the weakest plants.', answer: 'false' },
      { id: 'q3', kind: 'short', prompt: 'What does "transparent" mean in the second paragraph?', answer: 'Thin enough to see through.' },
      { id: 'q4', kind: 'short', prompt: 'Why is it important that Elena wrote her name on the envelope?', answer: 'It shows she is now part of the family tradition of saving the seeds.' },
      { id: 'q5', kind: 'open', prompt: 'What is something in your family that has been passed down? Why does it matter?' },
    ],
  },
  {
    id: 'flp-5-08',
    title: 'A Letter About the Lot on Fifth Street',
    text: `Dear Members of the City Council,

My name is Amara Haddad, and I am a fifth grader at Brookside Elementary. I am writing to ask you to turn the empty lot on Fifth Street into a community garden.

Right now, the lot is covered in weeds, broken glass and litter. Families walk the long way around it, and nobody uses it for anything. I believe it could become one of the most useful places in our neighborhood.

First, a garden would provide fresh vegetables. The closest grocery store is more than a mile away, and many families in our area do not have cars. If neighbors could grow tomatoes, lettuce and beans a few blocks from home, they could eat healthier meals without a long trip.

Second, a garden would help the environment. Plants absorb rainwater that would otherwise flood the street during storms. Flowers would attract bees and butterflies, which pollinate plants all over town.

Third, a garden would bring people together. My class surveyed forty families on our street, and thirty-one said they would volunteer to plant or water. Our school would also like to use a small section for science lessons, so students could study soil, seeds and insects up close.

I understand that a garden costs money. However, the hardware store on Elm Avenue has offered to donate lumber for raised beds, and our parent group has agreed to hold a fundraiser for tools and soil.

Please consider visiting the lot and imagining what it could become. Thank you for your time and for caring about our neighborhood.

Sincerely,
Amara Haddad`,
    grade: '5',
    difficulty: 'developing',
    genre: 'nonfiction',
    style: 'Persuasive letter',
    topic: 'environment',
    phonicsFocus: ['multisyllabic', 'general'],
    vocabulary: ['council', 'provide', 'absorb', 'pollinate', 'surveyed', 'donate'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'What is Amara\'s main purpose in writing this letter?', options: ['To persuade the council to build a community garden', 'To complain about her school', 'To ask for a new grocery store', 'To thank the hardware store'], answer: 'To persuade the council to build a community garden' },
      { id: 'q2', kind: 'tf', prompt: 'Amara\'s class surveyed families to find out if they would volunteer.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Name two reasons Amara gives for building the garden.', answer: 'Any two: fresh vegetables, helping the environment, bringing people together, science lessons.' },
      { id: 'q4', kind: 'short', prompt: 'Why does Amara mention the hardware store and the fundraiser?', answer: 'To show that the cost of the garden can be covered, answering a likely concern.' },
      { id: 'q5', kind: 'open', prompt: 'Which of Amara\'s reasons do you think is the most convincing? Why?' },
    ],
  },
  {
    id: 'flp-5-09',
    title: 'The Anchor Leg',
    text: `Coach Bell announced the relay order on Wednesday, and Kenji's stomach dropped when he heard his name in the last spot. The fourth runner was called the anchor. If the team was behind, the anchor had to catch up. If the team was ahead, the anchor had to hold on. Either way, everyone would be watching.

"Why me?" Kenji asked after practice. "Marcus is faster."

"Marcus is faster at the start," Coach Bell agreed. "You're stronger at the finish. You don't slow down when you're tired. That's what an anchor needs."

All week, Kenji practiced the handoff with Priya, who ran third. She would reach forward with the baton while he started jogging, his hand stretched back with the palm open. The first few tries were clumsy. Once, the baton clattered onto the track and rolled into the grass. By Friday, though, they could make the exchange without either of them looking.

On the day of the meet, the stands were packed. Kenji stood in the exchange zone, shaking out his legs. Down the track, the first runners exploded off the line. Their team fell behind on the second leg, and Priya started her lap in fourth place.

She passed one runner on the curve, then another. Kenji began to move. He felt the baton slap into his palm and closed his fingers around it.

The finish line looked impossibly far away. Halfway down the straightaway, his legs began to burn, but he remembered what Coach Bell had said. He didn't slow down. With ten meters left, he pulled even with the runner in first place.

They crossed the line almost together. Kenji didn't know who had won until he saw Priya leaping in the air, both arms raised.`,
    grade: '5',
    difficulty: 'intermediate',
    genre: 'fiction',
    style: 'Sports fiction',
    topic: 'sports',
    phonicsFocus: ['general', 'multisyllabic'],
    vocabulary: ['announced', 'anchor', 'exchange', 'clumsy', 'straightaway'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Why did Coach Bell choose Kenji to run the anchor leg?', options: ['He does not slow down when he is tired.', 'He is the fastest starter on the team.', 'He asked to run last.', 'Priya was injured.'], answer: 'He does not slow down when he is tired.' },
      { id: 'q2', kind: 'tf', prompt: 'Priya ran the third leg of the relay.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'What does "clumsy" mean in the fourth paragraph?', answer: 'Awkward or not smooth.' },
      { id: 'q4', kind: 'short', prompt: 'What clue at the end tells you the team probably won?', answer: 'Priya was leaping in the air with both arms raised.' },
      { id: 'q5', kind: 'open', prompt: 'How did Kenji\'s feelings change from the beginning to the end of the story?' },
    ],
  },
  {
    id: 'flp-5-10',
    title: 'Venus and Mars: Two Very Different Neighbors',
    text: `Earth sits between two rocky planets, Venus and Mars. Both are sometimes called Earth's neighbors, and both have been visited by spacecraft. Yet if you could stand on the surface of each one, you would discover that they are about as different as two worlds can be.

Venus is closer to the sun than Earth and is nearly the same size. For a long time, people imagined it might be a warm, tropical place. In reality, Venus is the hottest planet in our solar system, even hotter than Mercury, which is closer to the sun. Its thick atmosphere is made mostly of carbon dioxide, which traps heat like a heavy blanket. The air pressure on the surface is so crushing that the first landers sent there lasted only a short time before they stopped working.

Mars is farther from the sun and only about half as wide as Earth. Its atmosphere is extremely thin, so heat escapes easily, and most days are bitterly cold. The planet looks red because its dusty soil contains iron that has rusted. Mars is home to the largest volcano in the solar system, Olympus Mons, which is far taller than any mountain on Earth. Mars has two small moons, while Venus has none. Today, robotic rovers roll across the Martian surface, photographing dry riverbeds and testing rocks for signs that liquid water once flowed there.

The two planets also move strangely compared with each other. A day on Mars lasts only a little longer than a day on Earth. Venus, on the other hand, spins so slowly that one day there is longer than its entire year. It also spins in the opposite direction from most planets, so the sun would appear to rise in the west.

Scientists study both planets to learn how worlds that began in similar ways could end up so different, and what that might tell us about keeping our own planet healthy.`,
    grade: '5',
    difficulty: 'advanced',
    genre: 'informational',
    style: 'Compare and contrast',
    topic: 'space',
    phonicsFocus: ['multisyllabic'],
    vocabulary: ['tropical', 'atmosphere', 'pressure', 'extremely', 'opposite', 'similar'],
    questions: [
      { id: 'q1', kind: 'mc', prompt: 'Why is Venus hotter than Mercury?', options: ['Its thick atmosphere traps heat.', 'It is closer to the sun.', 'It has many active volcanoes.', 'It spins very quickly.'], answer: 'Its thick atmosphere traps heat.' },
      { id: 'q2', kind: 'tf', prompt: 'Mars looks red because of rusted iron in its soil.', answer: 'true' },
      { id: 'q3', kind: 'short', prompt: 'Give one way Venus and Mars are different.', answer: 'Possible answers: Venus is extremely hot and Mars is cold; Venus has a thick atmosphere and Mars has a thin one; a day on Venus is longer than its year.' },
      { id: 'q4', kind: 'mc', prompt: 'What does "extremely" mean in the third paragraph?', options: ['Very', 'Slightly', 'Never', 'Sometimes'], answer: 'Very' },
      { id: 'q5', kind: 'open', prompt: 'If you could send a robot to only one of these planets, which would you choose and why?' },
    ],
  },
];
