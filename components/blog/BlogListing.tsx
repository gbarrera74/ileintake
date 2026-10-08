import Link from 'next/link'
import Image from 'next/image'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'
import JsonLd from '@/lib/seo/JsonLd'
import { breadcrumb, SITE } from '@/lib/seo/schemas'
import { paginate, type PostMeta } from '@/lib/blog/posts'
import type { Archive } from '@/lib/blog/archives'
import { getTopic } from '@/lib/blog/taxonomy'
import PostCard, { ARROW } from './PostCard'
import Pagination from './Pagination'
import BlogToolbar from './BlogToolbar'
import ArchiveExplorer from './ArchiveExplorer'

export type ListingProps = {
  posts: PostMeta[]         // the full filtered list, newest first
  page: number
  base: string              // e.g. '/blog/' or '/blog/topic/irish-culture/'
  eyebrow: string
  title: React.ReactNode
  name: string              // plain-text name for breadcrumbs / schema
  subtitle: string
  image?: string
  activeTopic?: string
  activeCounty?: string
  subnav?: Archive['subnav']
  crumbs?: { label: string; href?: string }[]
}

export default function BlogListing({ posts, page, base, eyebrow, title, name, subtitle, image, activeTopic, activeCounty, subnav, crumbs }: ListingProps) {
  const { items, pages } = paginate(posts, page)
  // The newest story gets a feature card on the very first blog page only.
  const feature = base === '/blog/' && page === 1 ? items[0] : undefined
  const grid = feature ? items.slice(1) : items
  const trail = crumbs ?? [{ label: 'Blog' }]

  const collection = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: page > 1 ? `${name} — page ${page}` : name,
    description: subtitle,
    url: `${SITE.url}${page > 1 ? `${base}page/${page}/` : base}`,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: items.map((p, i) => ({
        '@type': 'ListItem',
        position: (page - 1) * 12 + i + 1,
        url: `${SITE.url}/blog/${p.slug}/`,
        name: p.title,
      })),
    },
  }

  return (
    <main>
      <JsonLd data={collection} />
      <JsonLd data={breadcrumb([
        { name: 'Blog', path: '/blog/' },
        ...trail.filter((c) => c.href && c.href !== '/blog/').map((c) => ({ name: c.label, path: c.href! })),
        ...(base !== '/blog/' ? [{ name, path: base }] : []),
      ])} />
      <PageHero eyebrow={eyebrow} title={title} subtitle={subtitle} image={image} breadcrumb={trail} />

      <section className="ile-section ile-section--cream ilb-listing">
        <div className="ile-container">
          <BlogToolbar active={activeTopic} activeCounty={activeCounty} />

          {subnav && (
            <nav className="ilb-subnav" aria-label={subnav.heading}>
              <h2>{subnav.heading}</h2>
              <div className="ilb-chips">
                {[subnav.all, ...subnav.links].map((l) => (
                  <Link key={l.href} href={l.href} className={`ilb-chip ilb-chip--place${l.active ? ' is-active' : ''}`} aria-current={l.active ? 'page' : undefined}>
                    {l.label}<span className="ilb-chip-n">{l.count}</span>
                  </Link>
                ))}
              </div>
            </nav>
          )}

          <p className="ilb-count">
            {posts.length} {posts.length === 1 ? 'story' : 'stories'}
            {pages > 1 && <> · page {page} of {pages}</>}
          </p>

          {feature && <FeatureCard post={feature} />}

          {grid.length > 0 ? (
            <div className="ilm-blog-grid ilb-grid">
              {grid.map((p, i) => <PostCard key={p.slug} post={p} priority={!feature && i < 3} />)}
            </div>
          ) : !feature && (
            <p className="ilb-empty">No stories here yet — <Link href="/blog/">see all stories</Link>.</p>
          )}

          <Pagination base={base} page={page} pages={pages} />
        </div>
      </section>

      <ArchiveExplorer />
      <CtaBand title="Want to Be Part of the Story?" />
    </main>
  )
}

function FeatureCard({ post }: { post: PostMeta }) {
  const topic = getTopic(post.topics[0])
  return (
    <Link href={`/blog/${post.slug}/`} className="ilb-feature">
      <div className="ilb-feature-img">
        <Image src={post.cover} alt="" fill priority sizes="(max-width: 860px) 100vw, 55vw" style={{ objectFit: 'cover' }} />
      </div>
      <div className="ilb-feature-body">
        <span className="ilb-feature-label">Latest story{topic && <> · {topic.label}</>}</span>
        <h2>{post.title}</h2>
        <p>{post.excerpt}</p>
        <div className="ilb-feature-meta">
          <time dateTime={post.isoDate}>{post.date}</time> · {post.readMinutes} min read
        </div>
        <span className="ilm-post-more">Read the story {ARROW}</span>
      </div>
    </Link>
  )
}
