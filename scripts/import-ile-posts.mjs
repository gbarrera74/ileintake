// Imports the hand-written SEO posts in content/blog-src/*.md into
// content/blog/<slug>.json and merges them into content/blog/_index.json.
//
//   node scripts/import-ile-posts.mjs
//
// Each Markdown file has YAML-ish front matter (one `key: "json value"` per
// line), a Markdown body with inline HTML (fact box, CTAs), and two JSON-LD
// <script> blocks at the end. The body becomes `html` blocks split at each
// <h2>, with the photos from PHOTOS below dropped in before the given
// sections. JSON-LD is pulled out and emitted by the post page.
//
// Posts with a future `date` stay hidden until that day and posts with
// `draft: true` never show — see isLive() in lib/blog/posts.ts. Re-run this
// script after editing any .md file; it is idempotent.

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { marked } from 'marked'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const SRC = path.join(ROOT, 'content/blog-src')
const OUT = path.join(ROOT, 'content/blog')
const IMG = path.join(ROOT, 'public')

const TOPIC_SLUG = {
  'For Parents': 'for-parents',
  'Study Abroad Tips': 'study-abroad-tips',
  'Gifts & Heritage': 'gifts-heritage',
  'Alumni Stories': 'alumni-stories',
  'Program News': 'program-news',
}

// Cover photo (hero, card, and the 1200×630 share image) plus in-body photos,
// each placed before the Nth <h2> section (1-based). All are ILE's own photos
// already used elsewhere on the site.
const PHOTOS = {
  'summer-programs-ireland-high-school-students': {
    cover: ['/images/hero-cliffs.webp', 'ILE students on the clifftops above the Atlantic'],
    body: [
      [2, '/images/ile-newtown-school.jpg', 'Morning class at Newtown School in Waterford'],
      [5, '/images/ile-kylemore-abbey-group.jpg', 'The ILE group at Kylemore Abbey in Connemara'],
    ],
  },
  'summer-study-abroad-program-cost': {
    cover: ['/images/ile-logan-airport-group.jpg', 'ILE students at Boston Logan before the group flight to Ireland'],
    body: [[3, '/images/ile-cahir-castle-group.jpg', 'Admission to sites like Cahir Castle is included in the program price']],
  },
  'is-ireland-safe-for-teenagers-summer-program': {
    cover: ['/images/ile-connemara-group.jpg', 'The ILE group together on a tour stop in Connemara'],
    body: [[3, '/images/ile-waterford-walking-tour.jpg', 'Students on a staff-led walking tour of Waterford']],
  },
  'best-summer-programs-ireland-teens-compared': {
    cover: ['/images/ile-poulnabrone-group.jpg', 'ILE students at Poulnabrone dolmen in the Burren'],
    body: [[3, '/images/ile-blarney-castle-group.jpg', 'The ILE group at Blarney Castle']],
  },
  'irish-life-experience-itinerary-25-days': {
    cover: ['/images/ile-cliffs-of-moher-group.jpg', 'The Cliffs of Moher, one of the stops on the ILE itinerary'],
    body: [
      [2, '/images/ile-croke-park.jpg', 'Croke Park in Dublin, where students watch a live GAA match'],
      [4, '/images/ile-dunluce-castle-group.jpg', 'The ILE group at Dunluce Castle on the Antrim coast'],
    ],
  },
  'what-summer-in-ireland-is-really-like-high-school': {
    cover: ['/images/photo-1749.jpg', 'Two ILE students laughing on a tour day'],
    body: [
      [2, '/images/ile-riverdance-group.jpg', 'A night out at Riverdance with the ILE group'],
      [4, '/images/programs-lawn-laughs.jpg', 'Free time on the lawn between classes'],
    ],
  },
  'does-study-abroad-high-school-help-college-applications': {
    cover: ['/images/classes-hero-ruin-group.jpg', 'ILE students exploring a medieval ruin during a history lesson'],
    body: [[2, '/images/ile-celtic-keychain-workshop.jpg', 'A Celtic design workshop, one of the graded ILE workshops']],
  },
  'teacher-recommendation-summer-program-template': {
    cover: ['/images/ile-newtown-school.jpg', 'ILE students in class at Newtown School'],
    body: [],
  },
  'irish-heritage-trip-gift-for-teenager': {
    cover: ['/images/programs-hero-kilkenny-castle.jpg', 'ILE students outside Kilkenny Castle'],
    body: [
      [2, '/images/students-hero-brigid-crosses.jpg', 'Students showing the St. Brigid\'s crosses they made by hand'],
      [4, '/images/ile-waterford-crystal.jpg', 'Watching master craftsmen at House of Waterford Crystal'],
    ],
  },
  'packing-list-ireland-summer-program-teens': {
    cover: ['/images/ile-giants-causeway-group.jpg', 'Rain jackets on at the Giant\'s Causeway'],
    body: [[3, '/images/blog-wheely-cover.jpg', 'Walking the stone-walled paths of Inis Mór in the Aran Islands']],
  },
  'summer-program-ireland-deadlines-after-early-bird': {
    cover: ['/images/photo-8282.jpg', 'ILE friends together on the program'],
    body: [],
  },
  'st-patricks-day-gift-teenager-summer-ireland': {
    cover: ['/images/students-hero-brigid-crosses.jpg', 'ILE students with handmade St. Brigid\'s crosses'],
    body: [[2, '/images/ile-hurling-workshop.jpg', 'A hurling workshop before the Croke Park match']],
  },
  'missed-deadline-summer-program-ireland-waitlist': {
    cover: ['/images/blog-kissain-cover.jpg', 'The ILE group on a mountain road in Kerry'],
    body: [],
  },
  'irish-life-experience-alumni-survey-one-year-later': {
    cover: ['/images/photo-1979.jpg', 'ILE friends, one summer later'],
    body: [],
  },
  'irish-life-experience-summer-2028': {
    cover: ['/images/hero-headland.jpg', 'The ILE group on a headland overlooking the sea'],
    body: [],
  },
}

function parseFrontMatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n/)
  if (!m) throw new Error('missing front matter')
  const fm = {}
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/)
    if (!kv) continue
    const [, k, v] = kv
    try { fm[k] = JSON.parse(v) } catch { fm[k] = v }
  }
  return { fm, body: src.slice(m[0].length) }
}

function dims(file) {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' })
  return { w: Number(out.match(/pixelWidth: (\d+)/)[1]), h: Number(out.match(/pixelHeight: (\d+)/)[1]) }
}

// 1200×630 share image cropped from the cover, at /images/blog/<slug>.jpg.
function makeOgImage(slug, cover) {
  const dest = path.join(IMG, 'images/blog', `${slug}.jpg`)
  if (fs.existsSync(dest)) return
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  const { w, h } = dims(path.join(IMG, cover))
  // Scale so the image covers 1200×630, then center-crop.
  const scale = Math.max(1200 / w, 630 / h)
  const tmp = `${dest}.tmp.jpg`
  execFileSync('sips', ['-s', 'format', 'jpeg', '-z', String(Math.ceil(h * scale)), String(Math.ceil(w * scale)), path.join(IMG, cover), '--out', tmp], { stdio: 'ignore' })
  execFileSync('sips', ['-c', '630', '1200', '-s', 'formatOptions', '82', tmp, '--out', dest], { stdio: 'ignore' })
  fs.rmSync(tmp)
}

const DISPLAY = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

const index = JSON.parse(fs.readFileSync(path.join(OUT, '_index.json'), 'utf8'))
const imported = []

for (const file of fs.readdirSync(SRC).filter((f) => /^\d+-.*\.md$/.test(f)).sort()) {
  const { fm, body: rawBody } = parseFrontMatter(fs.readFileSync(path.join(SRC, file), 'utf8'))
  const slug = fm.slug
  const photos = PHOTOS[slug]
  if (!photos) throw new Error(`no PHOTOS entry for ${slug}`)

  // Pull out JSON-LD, drop the leading "# H1" (the hero renders it).
  const jsonLd = []
  let body = rawBody.replace(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g, (_, json) => {
    jsonLd.push(JSON.parse(json))
    return ''
  })
  body = body.replace(/^\s*# .*\n/, '')

  const html = marked.parse(body, { gfm: true })
  const sections = html.split(/(?=<h2[ >])/).map((s) => s.trim()).filter(Boolean)

  const blocks = []
  sections.forEach((section, i) => {
    // sections[0] is the intro; sections[n] starts with the nth <h2>.
    for (const [before, src, alt] of photos.body) {
      if (before === i) blocks.push({ t: 'img', src, alt, ...dims(path.join(IMG, src)) })
    }
    blocks.push({ t: 'html', html: section })
  })

  const words = body.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length
  const [cover, coverAlt] = photos.cover
  makeOgImage(slug, cover)

  const meta = {
    slug,
    title: fm.h1,
    seoTitle: fm.title,
    description: fm.description,
    isoDate: fm.date,
    lastmod: fm.lastmod,
    date: DISPLAY(fm.date),
    author: fm.author,
    excerpt: fm.description,
    cover,
    coverAlt,
    ogImage: `/images/blog/${slug}.jpg`,
    topics: [TOPIC_SLUG[fm.topic] ?? (() => { throw new Error(`unknown topic ${fm.topic}`) })()],
    places: [],
    year: Number(fm.date.slice(0, 4)),
    readMinutes: Math.max(1, Math.round(words / 230)),
    counties: [],
    ...(fm.draft === true && { draft: true }),
  }
  fs.writeFileSync(path.join(OUT, `${slug}.json`), JSON.stringify({ ...meta, jsonLd, blocks }, null, 1) + '\n')
  imported.push(meta)
  console.log(`${fm.date}  ${fm.draft ? 'DRAFT ' : '      '}${slug}  (${blocks.length} blocks, ${words} words)`)
}

const slugs = new Set(imported.map((p) => p.slug))
const merged = [...imported, ...index.filter((p) => !slugs.has(p.slug))]
  .sort((a, b) => (a.isoDate < b.isoDate ? 1 : a.isoDate > b.isoDate ? -1 : 0))
fs.writeFileSync(path.join(OUT, '_index.json'), JSON.stringify(merged, null, 1) + '\n')
console.log(`\n${imported.length} posts imported; _index.json now has ${merged.length}.`)
