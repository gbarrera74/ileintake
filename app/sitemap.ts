import type { MetadataRoute } from 'next'
import { allPosts } from '@/lib/blog/posts'
import { archiveKeys } from '@/lib/blog/archives'
import { ambassadors } from '@/lib/content/pages'

import { SITE_URL } from '@/lib/seo/site'

const ROUTES = [
  '/',
  '/programs/',
  '/students/',
  '/students/classes/',
  '/students/workshops/',
  '/students/tours/',
  '/parents/',
  '/parents/faq/',
  '/parents/accommodations/',
  '/parents/travel/',
  '/about-us/',
  '/meet-the-team/',
  '/testimonials/',
  '/alumni/',
  '/apply/',
  '/contact/',
  '/blog/',
  '/gallery/',
  '/in-memoriam/',
  '/privacy-policy/',
  '/terms-of-service/',
]

// Picks up scheduled blog posts on their publish date.
export const revalidate = 3600

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  const staticEntries: MetadataRoute.Sitemap = ROUTES.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency: (path === '/' ? 'weekly' : 'monthly') as 'weekly' | 'monthly',
    priority: path === '/' ? 1 : path === '/apply/' || path === '/programs/' ? 0.9 : 0.7,
  }))
  const blogEntries: MetadataRoute.Sitemap = allPosts().map((p) => ({
    url: `${SITE_URL}/blog/${p.slug}/`,
    lastModified: new Date(p.lastmod ?? p.isoDate),
    changeFrequency: 'yearly' as const,
    priority: 0.6,
  }))
  // Topic, county, destination, and year hubs — the archive's entry points for crawlers.
  const archiveEntries: MetadataRoute.Sitemap = (['topic', 'county', 'place', 'year'] as const).flatMap((kind) =>
    archiveKeys(kind).map((key) => ({
      url: `${SITE_URL}/blog/${kind}/${key}/`,
      lastModified: now,
      changeFrequency: 'monthly' as const,
      priority: kind === 'year' ? 0.4 : 0.5,
    })),
  )
  archiveEntries.push({ url: `${SITE_URL}/blog/counties/`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 })
  const ambassadorEntries: MetadataRoute.Sitemap = ambassadors().map((a) => ({
    url: `${SITE_URL}/${a.slug}/`,
    changeFrequency: 'yearly' as const,
    priority: 0.5,
  }))
  return [...staticEntries, ...blogEntries, ...archiveEntries, ...ambassadorEntries]
}
