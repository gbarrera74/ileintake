import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import CtaBand from '@/components/CtaBand'
import Clover from '@/components/Clover'
import JsonLd from '@/lib/seo/JsonLd'
import { breadcrumb, SITE } from '@/lib/seo/schemas'
import { POSTS, getPost } from '@/lib/blog/posts'

export function generateStaticParams() {
  return POSTS.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) return { title: 'Not Found' }
  return {
    title: post.title,
    description: post.excerpt,
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.excerpt,
      publishedTime: post.isoDate,
      authors: [post.author],
    },
  }
}

const ARROW_L = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></svg>

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) notFound()

  // Article JSON-LD helps Google's Article rich results.
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.excerpt,
    datePublished: post.isoDate,
    image: `${SITE.url}${post.cover}`,
    author: { '@type': 'Organization', name: post.author },
    publisher: { '@id': `${SITE.url}/#organization` },
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE.url}/blog/${post.slug}/` },
  }

  const related = POSTS.filter((p) => p.slug !== post.slug).slice(0, 3)

  return (
    <main>
      <JsonLd data={articleSchema} />
      <JsonLd data={breadcrumb([{ name: 'Blog', path: '/blog/' }, { name: post.title, path: `/blog/${post.slug}/` }])} />

      {/* Article hero */}
      <section className="ilp-hero ilp-hero--photo">
        <Image className="ilp-hero-img" src={post.cover} alt="" aria-hidden="true" fill priority sizes="100vw" style={{ objectFit: 'cover' }} />
        <div className="ilp-hero-inner">
          <nav className="ilp-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span><span className="ilp-breadcrumb-sep">/</span><Link href="/blog/">Blog</Link></span>
            <span><span className="ilp-breadcrumb-sep">/</span><span className="ilp-breadcrumb-current">{post.title}</span></span>
          </nav>
          <span className="ilp-hero-clover"><Clover size={26} /></span>
          {post.tag && <span className="ile-eyebrow">{post.tag}</span>}
          <h1>{post.title}</h1>
          <p className="ilp-hero-sub">
            <time dateTime={post.isoDate}>{post.date}</time>
            {post.author && <> · {post.author}</>}
          </p>
        </div>
      </section>

      {/* Article body */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <article className="ilp-prose ilp-prose--center" style={{ margin: '0 auto' }}>
            {post.body.map((para, i) => <p key={i}>{para}</p>)}
          </article>
          <div className="ile-center" style={{ marginTop: 48 }}>
            <Link href="/blog/" className="ile-btn ile-btn--ghost">{ARROW_L} Back to all stories</Link>
          </div>
        </div>
      </section>

      {/* Related */}
      {related.length > 0 && (
        <section className="ile-section ile-section--white">
          <div className="ile-container">
            <h2 className="ile-h2 ile-center" style={{ marginBottom: 36 }}>More Stories</h2>
            <div className="ilm-blog-grid">
              {related.map((p) => (
                <Link href={`/blog/${p.slug}/`} className="ilm-post" key={p.slug}>
                  <div className="ilm-post-img"><Image src={p.cover} alt={p.title} width={800} height={520} sizes="(max-width: 900px) 100vw, 33vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                  <div className="ilm-post-body">
                    <div className="ilm-post-date">{p.date}</div>
                    <h3>{p.title}</h3>
                    <p>{p.excerpt}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <CtaBand title="Ready to Live a Story of Your Own?" />
    </main>
  )
}
