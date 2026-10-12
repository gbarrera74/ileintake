import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import BlogListing from './BlogListing'
import { getArchive, type ArchiveKind } from '@/lib/blog/archives'
import { paginate } from '@/lib/blog/posts'

export function archiveMetadata(kind: ArchiveKind, key: string, page = 1): Metadata {
  const a = getArchive(kind, key)
  if (!a) return { title: 'Not Found' }
  const label = kind === 'year' ? `${a.name} Stories` : a.name
  return {
    title: page > 1 ? `${label} — Page ${page} | Blog` : `${label} | Blog`,
    description: a.subtitle,
    alternates: { canonical: page > 1 ? `${a.base}page/${page}/` : a.base },
  }
}

export default function ArchivePage({ kind, k, page = 1 }: { kind: ArchiveKind; k: string; page?: number }) {
  const a = getArchive(kind, k)
  if (!a || !Number.isInteger(page) || page < 1 || page > paginate(a.posts, 1).pages) notFound()
  return (
    <BlogListing
      posts={a.posts}
      page={page}
      base={a.base}
      eyebrow={a.eyebrow}
      title={kind === 'year' ? <>Stories From <em>{a.name}</em></> : <em>{a.name}</em>}
      name={a.name}
      subtitle={a.subtitle}
      image={a.image}
      activeTopic={a.activeTopic}
      activeCounty={a.activeCounty}
      subnav={a.subnav}
      crumbs={[{ label: 'Blog', href: '/blog/' }, ...a.trail]}
    />
  )
}
