// Topic / place / year archive pages share one shape so their routes (and the
// paginated /page/N/ variants) stay one-liners.

import { postsInPlace, postsInTopic, postsInYear, years, paginate, type PostMeta } from './posts'
import { PLACES, TOPICS, getPlace, getTopic } from './taxonomy'

export type Archive = {
  base: string
  posts: PostMeta[]
  eyebrow: string
  name: string
  subtitle: string
  image?: string
  activeTopic?: string
}

export type ArchiveKind = 'topic' | 'place' | 'year'

export function getArchive(kind: ArchiveKind, key: string): Archive | null {
  if (kind === 'topic') {
    const t = getTopic(key)
    return t ? { base: `/blog/topic/${t.slug}/`, posts: postsInTopic(t.slug), eyebrow: 'Blog Topic', name: t.label, subtitle: t.description, image: t.image, activeTopic: t.slug } : null
  }
  if (kind === 'place') {
    const p = getPlace(key)
    return p ? { base: `/blog/place/${p.slug}/`, posts: postsInPlace(p.slug), eyebrow: 'Stories From', name: p.label, subtitle: p.description, image: p.image } : null
  }
  const y = Number(key)
  if (!years().includes(y)) return null
  return { base: `/blog/year/${y}/`, posts: postsInYear(y), eyebrow: 'From the Archive', name: `${y}`, subtitle: `Every Irish Life Experience story published in ${y}.` }
}

export function archiveKeys(kind: ArchiveKind): string[] {
  if (kind === 'topic') return TOPICS.map((t) => t.slug)
  if (kind === 'place') return PLACES.map((p) => p.slug)
  return years().map(String)
}

/** Every (key, page>=2) pair for the /page/N/ routes. */
export function archivePageParams(kind: ArchiveKind, param: string) {
  return archiveKeys(kind).flatMap((key) => {
    const { pages } = paginate(getArchive(kind, key)!.posts, 1)
    return Array.from({ length: pages - 1 }, (_, i) => ({ [param]: key, n: String(i + 2) }))
  })
}
