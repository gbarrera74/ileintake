import { allPosts, getPost } from '@/lib/blog/posts'
import { getCounty, getDestination, getTopic } from '@/lib/blog/taxonomy'

// Built once at build time; the search page fetches it on demand.
export const dynamic = 'force-static'
export const revalidate = 3600 // scheduled posts appear on their date

export function GET() {
  const index = allPosts().map((p) => {
    const body = getPost(p.slug)!.blocks
      .map((b) => ('html' in b ? b.html : b.t === 'list' ? b.items.join(' ') : ''))
      .join(' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&[a-z#0-9]+;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    return {
      s: p.slug,
      t: p.title,
      d: p.date,
      i: p.isoDate,
      e: p.excerpt,
      c: p.cover,
      g: [...p.topics.map((t) => getTopic(t)?.label), ...p.counties.map((x) => getCounty(x)?.label), ...p.places.map((x) => getDestination(x)?.label), String(p.year)].filter(Boolean),
      // First ~120 words is plenty to match on without shipping every post.
      b: body.split(' ').slice(0, 120).join(' '),
    }
  })
  return Response.json(index, { headers: { 'Cache-Control': 'public, max-age=3600' } })
}
