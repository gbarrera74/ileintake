// Topics and places used to organise the blog archive. Slugs must match the
// ones scripts/import-legacy.py assigns (TOPICS / PLACES there).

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
    slug: 'meet-the-team',
    label: 'Meet the Team',
    description: 'Introductions to the teachers, counselors, and staff who make each ILE summer happen.',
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
    slug: 'holidays',
    label: 'Holidays & Gift Ideas',
    description: 'Irish Christmas traditions, festive recipes, limericks, and gift ideas with an Irish flair.',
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

export const PLACES: Term[] = [
  { slug: 'waterford', label: 'Waterford', description: 'Stories from Waterford — Ireland’s oldest city and the first ILE home base at the Newtown School.', image: '/images/ile-waterford-walking-tour.jpg' },
  { slug: 'dublin', label: 'Dublin', description: 'Stories from Dublin — Croke Park, Trinity, the Guinness Storehouse, and life at the King’s Hospital.', image: '/images/ile-croke-park.jpg' },
  { slug: 'killarney-kerry', label: 'Killarney & Kerry', description: 'Stories from Killarney National Park and the Ring of Kerry.', image: '/images/photo-3301.jpg' },
  { slug: 'dingle', label: 'Dingle', description: 'Stories from the Dingle Peninsula and Slea Head.', image: '/images/hero-headland.jpg' },
  { slug: 'galway', label: 'Galway', description: 'Stories from Galway city, Connemara, and Kylemore Abbey.', image: '/images/ile-connemara-group.jpg' },
  { slug: 'aran-islands', label: 'Aran Islands', description: 'Stories from Inis Mór and the Aran Islands.', image: '/images/blog-wheely-cover.jpg' },
  { slug: 'cliffs-of-moher', label: 'Cliffs of Moher & the Burren', description: 'Stories from the Cliffs of Moher, the Burren, and Bunratty in County Clare.', image: '/images/ile-poulnabrone-group.jpg' },
  { slug: 'cork-blarney', label: 'Cork & Blarney', description: 'Stories from Cork, Cobh, and kissing the Blarney Stone.', image: '/images/ile-blarney-castle-group.jpg' },
  { slug: 'kilkenny', label: 'Kilkenny', description: 'Stories from Kilkenny Castle and the medieval city.', image: '/images/photo-8282.jpg' },
  { slug: 'cashel', label: 'Rock of Cashel', description: 'Stories from the Rock of Cashel and Cahir Castle.', image: '/images/ile-cahir-castle-group.jpg' },
  { slug: 'glendalough', label: 'Glendalough & Wicklow', description: 'Stories from Glendalough and the Wicklow Mountains.', image: '/images/photo-9343.jpg' },
  { slug: 'northern-ireland', label: 'Northern Ireland', description: 'Stories from Belfast, Derry, and the Giant’s Causeway.', image: '/images/ile-giants-causeway-group.jpg' },
]

export const getTopic = (slug: string) => TOPICS.find((t) => t.slug === slug)
export const getPlace = (slug: string) => PLACES.find((t) => t.slug === slug)
