import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'
import { POSTS } from '@/lib/blog/posts'

export const metadata: Metadata = {
  title: 'Blog',
  description:
    'News and stories from the Irish Life Experience — meet this summer\'s team, follow student adventures, and get a feel for the ILE family.',
}

const ARROW = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>

export default function BlogPage() {
  return (
    <main>
      <PageHero
        eyebrow="Blog"
        title={<>News &amp; <em>Stories</em></>}
        subtitle="Meet the team, follow this summer's adventures, and get a feel for the ILE family."
        breadcrumb={[{ label: 'Blog' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ilm-blog-grid">
            {POSTS.map((p) => (
              <Link href={`/blog/${p.slug}/`} className="ilm-post" key={p.slug}>
                <div className="ilm-post-img"><Image src={p.cover} alt={p.title} width={800} height={520} sizes="(max-width: 900px) 100vw, 33vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                <div className="ilm-post-body">
                  <div className="ilm-post-date">{p.date}</div>
                  <h3>{p.title}</h3>
                  <p>{p.excerpt}</p>
                  <span className="ilm-post-more">Read more {ARROW}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <CtaBand title="Want to Be Part of the Story?" />
    </main>
  )
}
