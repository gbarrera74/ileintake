// Blog data — content and photos scraped from the live WordPress site
// (irishlifeexperience.com) so what ships here matches what the client's
// audience already reads. Migrate to headless-WP or MDX before the volume
// grows past ~20 posts.

export type BlogPost = {
  slug: string
  title: string
  date: string        // display, e.g. 'May 12, 2026'
  isoDate: string     // machine-readable, e.g. '2026-05-12'
  author: string
  excerpt: string
  cover: string       // /images/... path
  body: string[]      // paragraphs
  tag?: string
}

export const POSTS: BlogPost[] = [
  {
    slug: 'meet-james-stone',
    title: 'Meet James Stone',
    date: 'May 12, 2026',
    isoDate: '2026-05-12',
    author: 'The ILE Team',
    excerpt: 'Meet James — a Waterford primary-school teacher and All-Ireland-winning piper who has been part of ILE since 2014.',
    cover: '/images/blog-james-cover.jpg',
    tag: 'Meet the Team',
    body: [
      'Hi Everyone! My name is James, and I am from Waterford City in Ireland. I’m a primary school teacher based in the seaside town of Tramore in County Waterford, and I have been teaching for the past seven years.',
      'I am very passionate about fitness and love staying active. If I am not in the gym, you will probably find me running, swimming, or out walking my dog, Bruno.',
      'I am also a musician and spend a lot of time practicing both the bagpipes and the uilleann pipes. Over the years, I have been lucky enough to win several All-Ireland titles, and in 2025, I achieved a world title as well.',
      'I have a huge love for GAA and really enjoy coaching and training the teams at my school. Being involved in sport and music has always been a big part of my life, and I love sharing that passion with others.',
      'My journey with the Irish Life Experience began back in 2014 with my friend Eddie, and it has been an incredible part of my life ever since. I truly enjoy seeing students experience Irish culture, step outside their comfort zones, and form lifelong friendships along the way. Every summer brings new memories, and I have certainly collected plenty of great stories over the years!',
    ],
  },
  {
    slug: 'meet-natalie-helser',
    title: 'Meet Natalie Helser',
    date: 'May 10, 2026',
    isoDate: '2026-05-10',
    author: 'The ILE Team',
    excerpt: 'Natalie went on the program in 2022 and returns every summer — this year as your Irish-American History teacher.',
    cover: '/images/blog-natalie-cover.jpeg',
    tag: 'Meet the Team',
    body: [
      'Hey All! My name is Natalie Helser, and I am beyond excited to be rejoining this year’s Irish Life Experience Dream Team as your Irish American History Teacher. I was lucky enough to attend in 2022 (It changed my life!), and have returned nearly every summer since as a Junior Counselor (It continued to change my life.). Ireland is truly the most special place, and it will be an honor to welcome our ILE ’26 crew to the Motherland.',
      'I am originally from Saint Ignatius, Montana, where my family runs a small organic farm, but after a gap year of backpacking Europe, I am now in my 3rd year studying Environmental Education and Spanish at Warren Wilson College in Asheville, North Carolina, where I also race for the Triathlon Team and work for our campus’s Herb Garden.',
      'If you can not find me on my bike, I am likely with my goofy cattle dog, Jose, concocting sourdough experiments, or knee-deep in too many projects to count. And if you can not find me there, I am probably in Ireland.',
      'Fáilte abhaile, ILE ’26!',
    ],
  },
  {
    slug: 'meet-tyler-krell',
    title: 'Meet Tyler Krell',
    date: 'May 7, 2026',
    isoDate: '2026-05-07',
    author: 'The ILE Team',
    excerpt: 'Tyler did the program as a student and returns this summer for his fourth trip, and third as a counsellor.',
    cover: '/images/blog-tyler-cover.jpeg',
    tag: 'Meet the Team',
    body: [
      'Hi Everyone! I am Tyler, and I am excited for my fourth trip with the Irish Life Experience! I actually went on this program as a student, so I know how impactful and memorable it can be. Coming back as a Counselor for the third time is something I am really grateful for.',
      'I am from Montana and studied finance at Carroll College. I have had the chance to travel and work in a variety of places, including studying abroad in Australia. My background includes tech, travel, and financial services, where I now help people plan for their future.',
      'Outside of work, I enjoy hiking, traveling, photography, pottery, and officiating basketball.',
      'I am here to help make this an unforgettable experience — can not wait to meet you all and explore the Emerald Isle together.',
    ],
  },
  {
    slug: 'kissaint-no-joke-today',
    title: 'Kissain’t no Joke Today',
    date: 'July 18, 2024',
    isoDate: '2024-07-18',
    author: 'ILE Diary',
    excerpt: 'A packed day on the Ring of Kerry — Ross Castle, Muckross House, Torc Waterfall, and a bittersweet goodbye to Mark.',
    cover: '/images/blog-kissain-cover.jpg',
    tag: 'On the Ground',
    body: [
      'Goooood moooorning from Killarney!!! What a fab day we have ahead of us! The Ring of Kerry, a fantastic drive. Everyone made their breakfast and packed their lunches, then hopped on the bus.',
      'Our first stop was Ross Castle, a lovely castle perched on the edge of an island-strewn lake. Some of the students had a lovely time skipping rocks, and Aidan had a fantastic time throwing huge rocks and making the biggest splash he could.',
      'After some pictures and a bit more marveling, we set off to Muckross House and Gardens! Here, everyone enjoyed the sweeping expanse of soft velvety lawn, then headed down to the gorgeous lake, where most waded in a few inches and resumed their rock skipping.',
      'We also had to say goodbye to our amazing, wonderful Mark — he has to head home to Waterford for his wedding! Whoop! He has really impacted the students, so it is an understatement to say that everyone was very sad to see him go. We LOVE you, Mark!',
      'Then, we set off to our next destination — Torc Waterfall! It was a grueling, sweaty, difficult hike to get to — an entire 65 feet of trail! Once there, everyone marveled at the rushing cascades of water bursting forth from the ferns and boulders.',
    ],
  },
  {
    slug: 'a-wheely-drizzly-delightful-day',
    title: 'A Wheely Drizzly, Delightful Day!',
    date: 'July 24, 2024',
    isoDate: '2024-07-24',
    author: 'ILE Diary',
    excerpt: 'A ferry to Inis Mór, bike rentals for the day, and the untamed magic of the Aran Islands.',
    cover: '/images/blog-wheely-cover.jpg',
    tag: 'On the Ground',
    body: [
      'Okay, I know I’ve started the blog with so many “Today is a much-awaited, beautiful day!” But it really is! That’s the beauty of the ILE and Ireland … every day is more special and amazing than the last.',
      'Today is no exception. After a gray and sleepy hour-long bus ride, we arrived at the Ferry Harbor, where we are heading to … Inis Mór!!!!! “Inis Mór” is one of the three Aran Islands (including Inis Meain and Inis Óirr), literally translating to “big island,” “medium island,” and “small island.” Really creative names!',
      'The 45-minute ferry ride over was fantastic, and most deigned to sit up top, watching the mainland shrink away and the tiny island grow closer, wild sea spray splashing their faces. We all got off at Kilronan Harbor, then got our bike rentals, buddied up, and were set loose for the day! (Well, until four.)',
      'Inis Mór is an absolutely gorgeous, unreal landscape. It’s the perfect description of untamed, rural, magical beauty — what with its rolling hills dotted with old stone fences, grazing draft horses and sheep and sweet cocoa cows, with its little rocky paths and crumbling ruins and storm-tossed cliffs — everyone fell in love.',
      'Some people immediately set off on their bikes to explore the many chilly beaches, The Worm Hole, or Dun Aengus — one of the old ruins — and some set off to find shelter in a warm restaurant for lunch before braving the rain once more.',
      'But, despite the drizzliness unabating (and even an absolute drenching downpour), everyone returned to the ferry hours later with — albeit cold — smiles and excited conversation. Some people even boasted new Aran knit sweaters and gifts for their friends and families!',
      'After the beautiful (and slightly storm-tossed) ferry ride home, we hopped onto the steamy bus and headed home. Yay for the Aran Islands!',
    ],
  },
  {
    slug: 'a-letter-to-ile-2024',
    title: 'A Letter to ILE 2024',
    date: 'July 24, 2024',
    isoDate: '2024-07-24',
    author: 'ILE Diary',
    excerpt: 'Three and a half weeks. One incredible group. A goodbye letter from Ireland at the end of ILE 2024.',
    cover: '/images/blog-letter-cover.jpg',
    tag: 'Reflections',
    body: [
      '… And so dawns the last day on this magical island. It’s strange how just three and a half weeks can change this small group of incredible human beings, but it’s true.',
      'These amazing people have become nothing short of a huge family, and coupled with the fact that we were gathered together on arguably the most incredible place on planet earth (or possibly the universe), it made the experience all that more special.',
      'From Kate’s sweet kindness and Tim’s quiet humor, to Danny’s wit and Joy’s — well, joy — everyone here became, and will forever stay, the most magical group of friends.',
      'So, as we take this final, bittersweet plane ride together, I offer a thank-you.',
      'To the amazing students of ILE ’24 — you guys were amazing. From the intense games of werewolf to late-night haircuts, from cafe hops and trad sessions — the memories created were some of the best yet.',
      'To Taryn, Kaylee, Clare, Helen, Brandon, and Mark — you guys were just wonderful, and the ILE will never be complete without you guys. The incredibly hard work you put into this program is just astounding. We love and dearly appreciate you all so much.',
      'And finally, to Ireland — the Motherland. Thank you for holding host to our little group, and proving to be a source of incredible fascination, wonder and enchantment to each soul that visits. We love you!',
      'And so, 28 students embark on that fanciful journey back home, scattered once more across the states. But this time it’s different. On the way here, just three and a half weeks ago, everyone was a group of strangers, unsure of who to talk to or what exactly they had just signed up for. But now, they return home as the dearest of friends, greatest of travelers, and utterly changed people. We love you, ILE 24.',
    ],
  },
]

export const getPost = (slug: string): BlogPost | undefined => POSTS.find((p) => p.slug === slug)
