// Topics, counties, and destinations used to organise the blog archive.
// Topic slugs must match TOPICS in scripts/import-legacy.py; county and
// destination slugs must match DESTINATIONS in scripts/places.py.

export type Term = {
  slug: string
  label: string
  description: string
  /** Fallback cover for posts in this term that have no photo of their own. */
  image: string
}

export const TOPICS: Term[] = [
  {
    slug: 'summer-diaries',
    label: 'Summer Diaries',
    description: 'Day-by-day stories from every ILE summer — the tours, the classes, the craic, written from the road.',
    image: '/images/ile-cliffs-of-moher-group.jpg',
  },
  {
    slug: 'for-parents',
    label: 'For Parents',
    description: 'Straight answers for parents weighing a summer in Ireland — cost, safety, deadlines, college applications, and how ILE works.',
    image: '/images/ile-logan-airport-group.jpg',
  },
  {
    slug: 'meet-the-team',
    label: 'Meet the Team',
    description: 'Introductions to the counselors, Staff, and teachers who make each ILE summer happen.',
    image: '/images/ile-newtown-school.jpg',
  },
  {
    slug: 'alumni-stories',
    label: 'Alumni Stories',
    description: 'Advice, reflections, and life updates from ILE alumni — in their own words.',
    image: '/images/ile-kylemore-abbey-group.jpg',
  },
  {
    slug: 'irish-culture',
    label: 'Irish Culture',
    description: 'Irish films, music, books, food, history, and everyday life — a taste of Ireland from home.',
    image: '/images/ile-riverdance-group.jpg',
  },
  {
    slug: 'gifts-heritage',
    label: 'Gifts and Heritage',
    description: 'Irish heritage trips, gift ideas with an Irish flair, Christmas traditions, festive recipes, and limericks.',
    image: '/images/ile-waterford-crystal.jpg',
  },
  {
    slug: 'study-abroad-tips',
    label: 'Study Abroad Tips',
    description: 'Why study abroad, how to fund it, and what students and parents say about going.',
    image: '/images/ile-logan-airport-group.jpg',
  },
  {
    slug: 'program-news',
    label: 'Program News',
    description: 'Reunions, memorial funds, livestreams, and other news from the ILE family.',
    image: '/images/photo-0887.jpg',
  },
]

export type Province = 'Munster' | 'Leinster' | 'Connacht' | 'Ulster'

export type County = {
  slug: string
  label: string        // 'County Kerry'
  short: string        // 'Kerry'
  province: Province
  description: string
  /** Optional hand-picked cover; otherwise the newest post's photo is used. */
  image?: string
}

export type Destination = {
  slug: string
  label: string
  county: string       // County slug
  description: string
  image?: string
}

export const PROVINCES: Province[] = ['Munster', 'Leinster', 'Connacht', 'Ulster']

// Every county an ILE summer has visited. Hubs with no posts are not built.
export const COUNTIES: County[] = [
  { slug: 'waterford', label: 'County Waterford', short: 'Waterford', province: 'Munster', description: 'Ireland’s oldest city and the first ILE home base at the Newtown School — plus Waterford Crystal, Tramore, and the Greenway.', image: '/images/ile-waterford-walking-tour.jpg' },
  { slug: 'kerry', label: 'County Kerry', short: 'Kerry', province: 'Munster', description: 'Killarney National Park, the Ring of Kerry, and the Dingle Peninsula — the Kingdom at its most beautiful.', image: '/images/hero-headland.jpg' },
  { slug: 'cork', label: 'County Cork', short: 'Cork', province: 'Munster', description: 'Kissing the Blarney Stone, Kinsale’s colourful streets, and Charles Fort on the harbour.', image: '/images/ile-blarney-castle-group.jpg' },
  { slug: 'clare', label: 'County Clare', short: 'Clare', province: 'Munster', description: 'The Cliffs of Moher, the lunar landscape of the Burren, and Bunratty Castle and Folk Park.', image: '/images/ile-cliffs-of-moher-group.jpg' },
  { slug: 'tipperary', label: 'County Tipperary', short: 'Tipperary', province: 'Munster', description: 'The Rock of Cashel and the mighty Cahir Castle on the River Suir.', image: '/images/ile-cahir-castle-group.jpg' },
  { slug: 'dublin', label: 'County Dublin', short: 'Dublin', province: 'Leinster', description: 'The capital — Croke Park, Trinity and the Book of Kells, Kilmainham Gaol, Howth, and life at the King’s Hospital.', image: '/images/ile-croke-park.jpg' },
  { slug: 'kilkenny', label: 'County Kilkenny', short: 'Kilkenny', province: 'Leinster', description: 'Kilkenny Castle and the medieval Marble City.', image: '/images/photo-8282.jpg' },
  { slug: 'wicklow', label: 'County Wicklow', short: 'Wicklow', province: 'Leinster', description: 'Glendalough’s glacial valley and the Wicklow Mountains — the Garden of Ireland.', image: '/images/photo-9343.jpg' },
  { slug: 'meath', label: 'County Meath', short: 'Meath', province: 'Leinster', description: 'Newgrange and the Boyne Valley — a passage tomb older than the pyramids.' },
  { slug: 'wexford', label: 'County Wexford', short: 'Wexford', province: 'Leinster', description: 'The Irish National Heritage Park — 9,000 years of Irish history in one walk.' },
  { slug: 'galway', label: 'County Galway', short: 'Galway', province: 'Connacht', description: 'Galway city, the Aran Islands, Connemara, and Kylemore Abbey — the cultural heart of the west.', image: '/images/ile-connemara-group.jpg' },
  { slug: 'sligo', label: 'County Sligo', short: 'Sligo', province: 'Connacht', description: 'Yeats Country, under the shadow of Benbulben.' },
  { slug: 'antrim', label: 'County Antrim', short: 'Antrim', province: 'Ulster', description: 'The Giant’s Causeway, the Carrick-a-Rede Rope Bridge, Dunluce Castle, and Titanic Belfast.', image: '/images/ile-giants-causeway-group.jpg' },
  { slug: 'derry', label: 'County Derry', short: 'Derry', province: 'Ulster', description: 'The walled city of Derry and the Bogside murals.' },
]

export const DESTINATIONS: Destination[] = [
  // Waterford
  { slug: 'waterford-city', label: 'Waterford City', county: 'waterford', description: 'Ireland’s oldest city, the Viking Triangle, and the Newtown School.', image: '/images/ile-newtown-school.jpg' },
  { slug: 'waterford-crystal', label: 'House of Waterford Crystal', county: 'waterford', description: 'Watching master craftsmen blow and cut world-famous crystal.', image: '/images/ile-waterford-crystal.jpg' },
  { slug: 'tramore', label: 'Tramore', county: 'waterford', description: 'The beach and the funfair at Tramore.' },
  { slug: 'waterford-greenway', label: 'Waterford Greenway', county: 'waterford', description: 'Freewheeling the old railway line beneath the Comeragh Mountains.' },
  { slug: 'dunmore-east', label: 'Dunmore East', county: 'waterford', description: 'The fishing village and cliffs of Dunmore East.' },
  // Dublin
  { slug: 'dublin-city', label: 'Dublin City', county: 'dublin', description: 'The streets, squares, and landmarks of the capital.' },
  { slug: 'croke-park', label: 'Croke Park', county: 'dublin', description: 'Live GAA matches and the museum at the home of Gaelic games.', image: '/images/ile-croke-park.jpg' },
  { slug: 'guinness-storehouse', label: 'Guinness Storehouse', county: 'dublin', description: 'St. James’s Gate and the view from the Gravity Bar.' },
  { slug: 'trinity-book-of-kells', label: 'Trinity College and the Book of Kells', county: 'dublin', description: 'The illuminated manuscript and the Long Room library.' },
  { slug: 'kilmainham-gaol', label: 'Kilmainham Gaol', county: 'dublin', description: 'Where the leaders of the 1916 Rising were held.' },
  { slug: 'howth', label: 'Howth', county: 'dublin', description: 'The cliff walk and harbour village on Dublin Bay.' },
  { slug: 'epic-museum', label: 'EPIC The Irish Emigration Museum', county: 'dublin', description: 'Twenty interactive galleries on the Irish abroad.' },
  { slug: 'facebook-hq', label: 'Facebook Dublin', county: 'dublin', description: 'Visits to Facebook’s international headquarters in Dublin.' },
  { slug: 'kings-hospital', label: 'The King’s Hospital', county: 'dublin', description: 'Life at the ILE’s Dublin home base in Palmerstown.' },
  // Kerry
  { slug: 'killarney', label: 'Killarney', county: 'kerry', description: 'Killarney town, Ross Castle, and the national park.', image: '/images/photo-3301.jpg' },
  { slug: 'muckross-house', label: 'Muckross House', county: 'kerry', description: 'The Victorian mansion and gardens on Muckross Lake.' },
  { slug: 'torc-waterfall', label: 'Torc Waterfall', county: 'kerry', description: 'The 65-foot waterfall at the base of Torc Mountain.' },
  { slug: 'ring-of-kerry', label: 'Ring of Kerry', county: 'kerry', description: 'Kenmare, Ladies View, Kissane Sheep Farm, and the coast road.' },
  { slug: 'gap-of-dunloe', label: 'Gap of Dunloe', county: 'kerry', description: 'The mountain pass between the Reeks and Purple Mountain.' },
  { slug: 'dingle', label: 'Dingle Peninsula', county: 'kerry', description: 'Slea Head, Inch Beach, and “the most beautiful place on earth.”', image: '/images/hero-headland.jpg' },
  // Galway
  { slug: 'galway-city', label: 'Galway City', county: 'galway', description: 'Eyre Square, Quay Street, and Salthill.' },
  { slug: 'aran-islands', label: 'Aran Islands', county: 'galway', description: 'Cycling Inis Mór and practising Gaelic with native speakers.', image: '/images/blog-wheely-cover.jpg' },
  { slug: 'connemara', label: 'Connemara', county: 'galway', description: 'Dan O’Hara’s Cottage and the Twelve Bens.', image: '/images/ile-connemara-group.jpg' },
  { slug: 'kylemore-abbey', label: 'Kylemore Abbey', county: 'galway', description: 'The fairytale abbey on its Connemara lake.', image: '/images/ile-kylemore-abbey-group.jpg' },
  // Clare
  { slug: 'cliffs-of-moher', label: 'Cliffs of Moher', county: 'clare', description: 'Sea cliffs rising more than 700 feet above the Atlantic.', image: '/images/ile-cliffs-of-moher-group.jpg' },
  { slug: 'the-burren', label: 'The Burren', county: 'clare', description: 'Aillwee Caves, the Birds of Prey center, and Poulnabrone Dolmen.', image: '/images/ile-poulnabrone-group.jpg' },
  { slug: 'bunratty', label: 'Bunratty Castle and Folk Park', county: 'clare', description: 'A medieval castle and a 19th-century village.' },
  { slug: 'doolin', label: 'Doolin', county: 'clare', description: 'The traditional music village on the Clare coast.' },
  // Cork
  { slug: 'blarney-castle', label: 'Blarney Castle', county: 'cork', description: 'Kissing the Blarney Stone for the gift of the gab.', image: '/images/ile-blarney-castle-group.jpg' },
  { slug: 'kinsale', label: 'Kinsale and Charles Fort', county: 'cork', description: 'The harbour town and its star-shaped fortress.' },
  { slug: 'cobh', label: 'Cobh', county: 'cork', description: 'The Titanic’s last port of call.' },
  { slug: 'cork-city', label: 'Cork City', county: 'cork', description: 'The Rebel City and the English Market.' },
  // Kilkenny, Tipperary, Wicklow, Meath, Wexford, Sligo
  { slug: 'kilkenny', label: 'Kilkenny Castle', county: 'kilkenny', description: 'Kilkenny Castle and the medieval city.', image: '/images/photo-8282.jpg' },
  { slug: 'rock-of-cashel', label: 'Rock of Cashel', county: 'tipperary', description: 'The medieval ecclesiastical site above Cashel town.' },
  { slug: 'cahir-castle', label: 'Cahir Castle', county: 'tipperary', description: 'A castle on a rocky island in the River Suir.', image: '/images/ile-cahir-castle-group.jpg' },
  { slug: 'glendalough', label: 'Glendalough', county: 'wicklow', description: 'St. Kevin’s monastic site in a glacial valley.', image: '/images/photo-9343.jpg' },
  { slug: 'wicklow-mountains', label: 'Wicklow Mountains', county: 'wicklow', description: 'Powerscourt and the Wicklow uplands.' },
  { slug: 'newgrange', label: 'Newgrange', county: 'meath', description: 'The Neolithic passage tomb in the Boyne Valley.' },
  { slug: 'irish-national-heritage-park', label: 'Irish National Heritage Park', county: 'wexford', description: '9,000 years of Irish history at Ferrycarrig.' },
  { slug: 'sligo', label: 'Sligo and Yeats Country', county: 'sligo', description: 'Drumcliff, Benbulben, and W.B. Yeats’s grave.' },
  // Antrim and Derry
  { slug: 'giants-causeway', label: 'Giant’s Causeway', county: 'antrim', description: '40,000 basalt columns on the North Atlantic coast.', image: '/images/ile-giants-causeway-group.jpg' },
  { slug: 'carrick-a-rede', label: 'Carrick-a-Rede Rope Bridge', county: 'antrim', description: 'The rope bridge to Carrickarede Island.' },
  { slug: 'dunluce-castle', label: 'Dunluce Castle', county: 'antrim', description: 'Clifftop castle ruins on the Causeway Coast.', image: '/images/ile-dunluce-castle-group.jpg' },
  { slug: 'belfast', label: 'Belfast and Titanic Belfast', county: 'antrim', description: 'Titanic Belfast, built where the ship was designed and launched.' },
  { slug: 'derry', label: 'Derry', county: 'derry', description: 'The city walls and the Bogside.' },
]

export const getTopic = (slug: string) => TOPICS.find((t) => t.slug === slug)
export const getCounty = (slug: string) => COUNTIES.find((c) => c.slug === slug)
export const getDestination = (slug: string) => DESTINATIONS.find((d) => d.slug === slug)
export const destinationsIn = (county: string) => DESTINATIONS.filter((d) => d.county === county)
