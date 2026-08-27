import type { MetadataRoute } from 'next'
import { POSTS } from '@/lib/blog/posts'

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
  '/privacy-policy/',
  '/terms-of-service/',
]

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  const staticEntries: MetadataRoute.Sitemap = ROUTES.map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency: (path === '/' ? 'weekly' : 'monthly') as 'weekly' | 'monthly',
    priority: path === '/' ? 1 : path === '/apply/' || path === '/programs/' ? 0.9 : 0.7,
  }))
  const blogEntries: MetadataRoute.Sitemap = POSTS.map((p) => ({
    url: `${SITE_URL}/blog/${p.slug}/`,
    lastModified: new Date(p.isoDate),
    changeFrequency: 'yearly' as const,
    priority: 0.6,
  }))
  return [...staticEntries, ...blogEntries]
}
