import type { Metadata } from 'next'
import { Suspense } from 'react'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'
import ArchiveExplorer from '@/components/blog/ArchiveExplorer'
import SearchResults from '@/components/blog/SearchResults'

export const metadata: Metadata = {
  title: 'Search the Blog',
  description: 'Search nearly two decades of Irish Life Experience stories by place, person, topic, or year.',
  alternates: { canonical: '/blog/search/' },
  // Result pages are thin and endless; keep them out of the index.
  robots: { index: false, follow: true },
}

export default function BlogSearchPage() {
  return (
    <main>
      <PageHero
        eyebrow="Blog"
        title={<>Search the <em>Archive</em></>}
        subtitle="Find any story from any ILE summer — search by place, person, topic, or year."
        breadcrumb={[{ label: 'Blog', href: '/blog/' }, { label: 'Search' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          {/* useSearchParams needs a Suspense boundary on a static page. */}
          <Suspense fallback={<p className="ilb-count">Loading the archive…</p>}>
            <SearchResults />
          </Suspense>
        </div>
      </section>
      <ArchiveExplorer />
      <CtaBand title="Want to Be Part of the Story?" />
    </main>
  )
}
