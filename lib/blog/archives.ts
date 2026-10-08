// Topic / county / destination / year archive pages share one shape so their
// routes (and the paginated /page/N/ variants) stay one-liners.

import { postsInCounty, postsInPlace, postsInTopic, postsInYear, years, paginate, type PostMeta } from './posts'
import { COUNTIES, DESTINATIONS, TOPICS, destinationsIn, getCounty, getDestination, getTopic } from './taxonomy'

export type SubLink = { label: string; href: string; count: number; active?: boolean }

export type Archive = {
  base: string
  posts: PostMeta[]
  eyebrow: string
  name: string
  subtitle: string
  image?: string
  activeTopic?: string
  activeCounty?: string
  /** Breadcrumb trail after "Blog". */
  trail: { label: string; href?: string }[]
  /** Destination filters shown above the grid on county and destination pages. */
  subnav?: { heading: string; all: SubLink; links: SubLink[] }
}

export type ArchiveKind = 'topic' | 'county' | 'place' | 'year'

const coverOf = (posts: PostMeta[]) => posts[0]?.cover

/** Destinations in a county that have posts, busiest first. */
export function countyDestinations(county: string, active?: string): SubLink[] {
  return destinationsIn(county)
    .map((d) => ({ label: d.label, href: `/blog/place/${d.slug}/`, count: postsInPlace(d.slug).length, active: d.slug === active }))
    .filter((l) => l.count > 0)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

function countySubnav(county: string, active?: string): Archive['subnav'] {
  const c = getCounty(county)!
  return {
    heading: `Destinations in ${c.label}`,
    all: { label: `All of ${c.short}`, href: `/blog/county/${c.slug}/`, count: postsInCounty(c.slug).length, active: !active },
    links: countyDestinations(county, active),
  }
}

export function getArchive(kind: ArchiveKind, key: string): Archive | null {
  if (kind === 'topic') {
    const t = getTopic(key)
    return t ? { base: `/blog/topic/${t.slug}/`, posts: postsInTopic(t.slug), eyebrow: 'Blog Topic', name: t.label, subtitle: t.description, image: t.image, activeTopic: t.slug, trail: [{ label: t.label }] } : null
  }
  if (kind === 'county') {
    const c = getCounty(key)
    const posts = c ? postsInCounty(c.slug) : []
    if (!c || !posts.length) return null
    return {
      base: `/blog/county/${c.slug}/`, posts, eyebrow: `${c.province} · Stories From`, name: c.label, subtitle: c.description,
      image: c.image ?? coverOf(posts), activeCounty: c.slug,
      trail: [{ label: 'Counties', href: '/blog/counties/' }, { label: c.label }],
      subnav: countySubnav(c.slug),
    }
  }
  if (kind === 'place') {
    const d = getDestination(key)
    const posts = d ? postsInPlace(d.slug) : []
    if (!d || !posts.length) return null
    const c = getCounty(d.county)!
    return {
      base: `/blog/place/${d.slug}/`, posts, eyebrow: `${c.label} · Stories From`, name: d.label, subtitle: d.description,
      image: d.image ?? coverOf(posts), activeCounty: c.slug,
      trail: [{ label: 'Counties', href: '/blog/counties/' }, { label: c.label, href: `/blog/county/${c.slug}/` }, { label: d.label }],
      subnav: countySubnav(c.slug, d.slug),
    }
  }
  const y = Number(key)
  if (!years().includes(y)) return null
  return { base: `/blog/year/${y}/`, posts: postsInYear(y), eyebrow: 'From the Archive', name: `${y}`, subtitle: `Every Irish Life Experience story published in ${y}.`, trail: [{ label: `${y}` }] }
}

export function archiveKeys(kind: ArchiveKind): string[] {
  if (kind === 'topic') return TOPICS.map((t) => t.slug)
  if (kind === 'county') return COUNTIES.map((c) => c.slug).filter((s) => postsInCounty(s).length)
  if (kind === 'place') return DESTINATIONS.map((d) => d.slug).filter((s) => postsInPlace(s).length)
  return years().map(String)
}

/** Every (key, page>=2) pair for the /page/N/ routes. */
export function archivePageParams(kind: ArchiveKind, param: string) {
  return archiveKeys(kind).flatMap((key) => {
    const { pages } = paginate(getArchive(kind, key)!.posts, 1)
    return Array.from({ length: pages - 1 }, (_, i) => ({ [param]: key, n: String(i + 2) }))
  })
}
