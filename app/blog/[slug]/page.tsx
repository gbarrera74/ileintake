import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import Clover from '@/components/Clover'
import PostCard from '@/components/blog/PostCard'
import PostBody from '@/components/blog/PostBody'
import GuideRequest from '@/components/blog/GuideRequest'
import JsonLd from '@/lib/seo/JsonLd'
import { breadcrumb, SITE } from '@/lib/seo/schemas'
import { allPosts, getPost, neighbours, relatedPosts } from '@/lib/blog/posts'
import { getCounty, getDestination, getTopic } from '@/lib/blog/taxonomy'

// Scheduled posts aren't in the build's params; they render on demand once
// their date arrives (getPost returns nothing before then → 404).
export const dynamicParams = true
export const revalidate = 3600

// The pillar guide every other post points back to.
const HUB_SLUG = 'summer-programs-ireland-high-school-students'

export function generateStaticParams() {
  return allPosts().map((p) => ({ slug: p.slug }))
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) return { title: 'Not Found' }
  const description = post.description ?? post.excerpt
  const image = post.ogImage ?? post.cover
  return {
    // Imported posts carry a search-sized <title>; skip the site suffix for them.
    title: post.seoTitle ? { absolute: post.seoTitle } : post.title,
    description,
    alternates: { canonical: `/blog/${post.slug}/` },
    twitter: { card: 'summary_large_image', title: post.seoTitle ?? post.title, description, images: [image] },
    openGraph: {
      type: 'article',
      url: `/blog/${post.slug}/`,
      siteName: 'Irish Life Experience',
      title: post.seoTitle ?? post.title,
      description,
      publishedTime: post.isoDate,
      ...(post.lastmod && { modifiedTime: post.lastmod }),
      authors: [post.author],
      tags: [...post.topics.map((t) => getTopic(t)?.label), ...post.counties.map((c) => getCounty(c)?.label), ...post.places.map((p) => getDestination(p)?.label)].filter(Boolean) as string[],
      images: [post.ogImage ? { url: post.ogImage, width: 1200, height: 630, alt: post.coverAlt ?? post.title } : { url: post.cover }],
    },
  }
}

const PIN = <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></svg>

const ARROW_L = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) notFound()

  const topics = post.topics.map(getTopic).filter((t) => t !== undefined)
  const counties = post.counties.map(getCounty).filter((c) => c !== undefined)
  const places = post.places.map(getDestination).filter((p) => p !== undefined)
  const { newer, older } = neighbours(post.slug)
  const related = relatedPosts(post, 3)
  const hub = post.slug === HUB_SLUG ? undefined : getPost(HUB_SLUG)
  const words = post.blocks.reduce((n, b) => n + ('html' in b ? b.html.split(/\s+/).length : 0), 0)

  // BlogPosting JSON-LD for Google's article results.
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.isoDate,
    image: `${SITE.url}${post.cover}`,
    author: { '@type': 'Organization', name: post.author === 'ILE Diary' ? 'Irish Life Experience' : post.author },
    publisher: { '@id': `${SITE.url}/#organization` },
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE.url}/blog/${post.slug}/` },
    articleSection: topics[0]?.label,
    keywords: [...topics.map((t) => t.label), ...counties.map((c) => c.label), ...places.map((p) => p.label), String(post.year)].join(', '),
    ...(words > 0 && { wordCount: words }),
  }

  return (
    <main>
      {/* Imported posts ship their own Article + FAQPage schema. */}
      {post.jsonLd ? post.jsonLd.map((d, i) => <JsonLd key={i} data={d} />) : <JsonLd data={articleSchema} />}
      <JsonLd data={breadcrumb([{ name: 'Blog', path: '/blog/' }, { name: post.title, path: `/blog/${post.slug}/` }])} />

      {/* Article hero */}
      <section className="ilp-hero ilp-hero--photo">
        <Image className="ilp-hero-img" src={post.cover} alt="" aria-hidden="true" fill priority sizes="100vw" style={{ objectFit: 'cover' }} />
        <div className="ilp-hero-inner">
          <nav className="ilp-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span><span className="ilp-breadcrumb-sep">/</span><Link href="/blog/">Blog</Link></span>
            {topics[0] && <span><span className="ilp-breadcrumb-sep">/</span><Link href={`/blog/topic/${topics[0].slug}/`}>{topics[0].label}</Link></span>}
          </nav>
          <span className="ilp-hero-clover"><Clover size={26} /></span>
          {topics[0] && <span className="ile-eyebrow">{topics[0].label}</span>}
          <h1>{post.title}</h1>
          <p className="ilp-hero-sub">
            <time dateTime={post.isoDate}>{post.date}</time>
            {post.author && <> · {post.author}</>}
            <> · {post.readMinutes} min read</>
          </p>
        </div>
      </section>

      {/* Article body */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <article className="ilp-prose ilp-prose--center ilb-article">
            <PostBody blocks={post.blocks} />
          </article>
          {post.blocks.some((b) => b.t === 'html' && b.html.includes('data-cta="guide"')) && <GuideRequest />}

          {hub && (
            <p className="ilb-hub">
              Planning a summer in Ireland for your teen? Start with <Link href={`/blog/${hub.slug}/`}>{hub.title}</Link>.
            </p>
          )}

          <div className="ilb-tags" aria-label="Filed under">
            {topics.map((t) => <Link key={t.slug} href={`/blog/topic/${t.slug}/`} className="ilb-chip">{t.label}</Link>)}
            {counties.map((c) => <Link key={c.slug} href={`/blog/county/${c.slug}/`} className="ilb-chip ilb-chip--place">{PIN}{c.label}</Link>)}
            {places.map((p) => <Link key={p.slug} href={`/blog/place/${p.slug}/`} className="ilb-chip ilb-chip--place">{p.label}</Link>)}
            <Link href={`/blog/year/${post.year}/`} className="ilb-chip ilb-chip--year">{post.year}</Link>
          </div>

          {(newer || older) && (
            <nav className="ilb-prevnext" aria-label="More stories">
              {older ? (
                <Link href={`/blog/${older.slug}/`} rel="prev"><span>← Previous story</span><strong>{older.title}</strong></Link>
              ) : <span />}
              {newer ? (
                <Link href={`/blog/${newer.slug}/`} rel="next" className="is-next"><span>Next story →</span><strong>{newer.title}</strong></Link>
              ) : <span />}
            </nav>
          )}

          <div className="ile-center" style={{ marginTop: 28 }}>
            <Link href="/blog/" className="ile-btn ile-btn--ghost">{ARROW_L} Back to all stories</Link>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="ile-section ile-section--white">
          <div className="ile-container">
            <h2 className="ile-h2 ile-center">More Stories Like This</h2>
            <div className="ilm-blog-grid ilb-related">
              {related.map((p) => <PostCard key={p.slug} post={p} />)}
            </div>
          </div>
        </section>
      )}

    </main>
  )
}
