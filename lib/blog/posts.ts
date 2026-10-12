// Blog data. The archive lives in content/blog/ — one JSON file per post,
// generated from the old WordPress site by scripts/import-legacy.py — with
// the hand-edited posts in ./curated.ts laid over the top.
//
// Server-only: reads the filesystem at build time.

import fs from 'node:fs'
import path from 'node:path'
import { CURATED } from './curated'
import { TOPICS, getTopic } from './taxonomy'

export type Img = { src: string; alt: string; w: number; h: number; caption?: string }

// Inline `html` fields are produced by the import script from escaped text and
// only ever contain <a>, <strong>, <em> and <br>, so they are safe to render.
export type Block =
  | { t: 'p'; html: string }
  | { t: 'h'; level: 2 | 3; html: string }
  | { t: 'list'; ordered: boolean; items: string[] }
  | { t: 'quote'; html: string; cite?: string }
  | ({ t: 'img' } & Img)
  | { t: 'gallery'; images: Img[] }
  | { t: 'video'; provider: 'youtube' | 'vimeo'; id: string }
  | { t: 'button'; href: string; label: string }
  // Rendered Markdown from scripts/import-ile-posts.mjs (our own content in
  // content/blog-src/): headings, lists, tables, the fact box and CTAs.
  | { t: 'html'; html: string }

export type PostMeta = {
  slug: string
  title: string
  date: string        // display, e.g. 'May 12, 2026'
  isoDate: string     // e.g. '2026-05-12'
  author: string
  excerpt: string
  cover: string       // always set — falls back to the topic image
  topics: string[]
  places: string[]    // destination slugs (lib/blog/taxonomy.ts DESTINATIONS)
  counties: string[]  // county slugs, derived from places
  year: number
  readMinutes: number
  /** Kept for the home page cards, which show a single label. */
  tag?: string
  // Set on posts from scripts/import-ile-posts.mjs.
  seoTitle?: string      // <title>, already sized for search results
  description?: string   // meta description
  lastmod?: string
  coverAlt?: string
  ogImage?: string       // 1200×630 share image
  draft?: boolean
}

export type BlogPost = PostMeta & { blocks: Block[]; jsonLd?: Record<string, unknown>[] }

const DIR = path.join(process.cwd(), 'content/blog')

const CURATED_TOPIC: Record<string, string> = {
  'Meet the Team': 'meet-the-team',
  'On the Ground': 'summer-diaries',
  Reflections: 'summer-diaries',
}

type Raw = Omit<PostMeta, 'cover' | 'tag'> & { cover: string | null }

function finish(p: Raw): PostMeta {
  const curated = CURATED.find((c) => c.slug === p.slug)
  const topics = curated?.tag && CURATED_TOPIC[curated.tag]
    ? [CURATED_TOPIC[curated.tag], ...p.topics.filter((t) => t !== CURATED_TOPIC[curated.tag!])]
    : p.topics
  const cover = curated?.cover ?? p.cover ?? getTopic(topics[0])?.image ?? TOPICS[0].image
  return {
    ...p,
    ...(curated && {
      title: curated.title,
      date: curated.date,
      isoDate: curated.isoDate,
      author: curated.author,
      excerpt: curated.excerpt,
    }),
    topics,
    cover,
    tag: curated?.tag ?? getTopic(topics[0])?.label,
  }
}

let cache: PostMeta[] | null = null

/** Every post including drafts and scheduled ones, newest first. */
function everyPost(): PostMeta[] {
  if (cache) return cache
  const raw = JSON.parse(fs.readFileSync(path.join(DIR, '_index.json'), 'utf8')) as Raw[]
  cache = raw.map(finish).sort((a, b) => (a.isoDate < b.isoDate ? 1 : a.isoDate > b.isoDate ? -1 : 0))
  return cache
}

/**
 * Today in Boston, as YYYY-MM-DD. Scheduled posts go live at midnight
 * Eastern on their isoDate; pages that list posts set `revalidate = 3600`
 * so they appear without a rebuild. BLOG_NOW=2026-11-01 previews a date.
 */
export function today(): string {
  return process.env.BLOG_NOW ?? new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

export const isLive = (p: PostMeta) => !p.draft && p.isoDate <= today()

/** Every published post, newest first. */
export function allPosts(): PostMeta[] {
  return everyPost().filter(isLive)
}

export function getPost(slug: string): BlogPost | undefined {
  const meta = allPosts().find((p) => p.slug === slug)
  if (!meta) return undefined
  const file = path.join(DIR, `${slug}.json`)
  const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  let blocks: Block[] = (data.blocks ?? []).map(unlinkUnpublished)
  if (!blocks.length) {
    const curated = CURATED.find((c) => c.slug === slug)
    blocks = (curated?.body ?? []).map((html) => ({ t: 'p' as const, html: escapeHtml(html) }))
  }
  return { ...meta, blocks, ...(data.jsonLd && { jsonLd: data.jsonLd }) }
}

// A post may link to one that is scheduled later or held as a draft; show
// that link as plain text until its target goes live, so it never 404s.
function unlinkUnpublished(b: Block): Block {
  if (b.t !== 'html') return b
  const html = b.html.replace(/<a href="\/blog\/([a-z0-9-]+)\/"[^>]*>(.*?)<\/a>/g, (link, slug: string, text: string) => {
    const target = everyPost().find((p) => p.slug === slug)
    return target && !isLive(target) ? text : link
  })
  return { ...b, html }
}

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export const postsInTopic = (slug: string) => allPosts().filter((p) => p.topics.includes(slug))
export const postsInPlace = (slug: string) => allPosts().filter((p) => p.places.includes(slug))
export const postsInCounty = (slug: string) => allPosts().filter((p) => p.counties.includes(slug))
export const postsInYear = (year: number) => allPosts().filter((p) => p.year === year)

/** Years that have posts, newest first. */
export function years(): number[] {
  return [...new Set(allPosts().map((p) => p.year))].sort((a, b) => b - a)
}

/** Posts sharing the most topics/places/year with `post`, newest first on ties. */
export function relatedPosts(post: PostMeta, n = 3): PostMeta[] {
  return allPosts()
    .filter((p) => p.slug !== post.slug)
    .map((p) => ({
      p,
      score:
        p.places.filter((x) => post.places.includes(x)).length * 3 +
        p.counties.filter((x) => post.counties.includes(x)).length +
        p.topics.filter((x) => post.topics.includes(x)).length * 2 +
        (p.year === post.year ? 2 : 0),
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (a.p.isoDate < b.p.isoDate ? 1 : -1))
    .slice(0, n)
    .map((x) => x.p)
}

/** Neighbours in date order: `newer` was published after, `older` before. */
export function neighbours(slug: string): { newer?: PostMeta; older?: PostMeta } {
  const all = allPosts()
  const i = all.findIndex((p) => p.slug === slug)
  return { newer: i > 0 ? all[i - 1] : undefined, older: i >= 0 ? all[i + 1] : undefined }
}

export const PER_PAGE = 12

export function paginate<T>(items: T[], page: number) {
  const pages = Math.max(1, Math.ceil(items.length / PER_PAGE))
  return { items: items.slice((page - 1) * PER_PAGE, page * PER_PAGE), pages }
}
