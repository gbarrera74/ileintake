import { allPosts } from '@/lib/blog/posts'
import { SITE } from '@/lib/seo/schemas'

export const dynamic = 'force-static'
export const revalidate = 3600 // scheduled posts appear on their date

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function GET() {
  const items = allPosts().slice(0, 30).map((p) => `
    <item>
      <title>${esc(p.title)}</title>
      <link>${SITE.url}/blog/${p.slug}/</link>
      <guid>${SITE.url}/blog/${p.slug}/</guid>
      <pubDate>${new Date(`${p.isoDate}T12:00:00Z`).toUTCString()}</pubDate>
      <description>${esc(p.excerpt)}</description>
    </item>`).join('')
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Irish Life Experience Blog</title>
    <link>${SITE.url}/blog/</link>
    <atom:link href="${SITE.url}/blog/feed.xml" rel="self" type="application/rss+xml" />
    <description>Stories from every Irish Life Experience summer in Ireland.</description>
    <language>en-us</language>${items}
  </channel>
</rss>`
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } })
}
