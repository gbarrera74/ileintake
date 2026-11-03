import type { Metadata } from 'next'
import Link from 'next/link'
import PageHero from '@/components/PageHero'
import Gallery from '@/components/blog/Gallery'
import { getLegacyPage } from '@/lib/content/pages'
import { years } from '@/lib/blog/posts'
import { PROGRAM } from '@/lib/program'

export const metadata: Metadata = {
  title: 'Photo Gallery',
  description: 'Photos from Irish Life Experience summers — castles, cliffs, classes, Croke Park, and the friendships made along the way.',
  alternates: { canonical: '/gallery/' },
}

export default function GalleryPage() {
  const page = getLegacyPage('gallery')!
  return (
    <main>
      <PageHero
        eyebrow="Gallery"
        title={<>Snapshots of an <em>Irish Summer</em></>}
        subtitle="Castles and cliffs, classrooms and céilís — a look at life on the Irish Life Experience."
        image="/images/ile-cliffs-of-moher-group.jpg"
        breadcrumb={[{ label: 'Gallery' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ile-center" style={{ maxWidth: 760, margin: '0 auto 40px' }}>
            <p>
              Every photo here comes from a real Irish Life Experience summer. Since 1998, students have spent{' '}
              {PROGRAM.days} days living in four Irish home bases: Waterford, Dublin, Killarney, and Galway. You&apos;ll
              see them in <Link href="/students/classes/">class</Link>, on <Link href="/students/tours/">tours</Link> to
              places like the Cliffs of Moher and Blarney Castle, trying hurling and tin whistle in{' '}
              <Link href="/students/workshops/">workshops</Link>, and making friends they keep long after the flight home.
            </p>
          </div>
          {page.blocks.map((b, i) =>
            b.t === 'h' ? <h2 key={i} className="ile-h2 ile-center ilb-gallery-heading" dangerouslySetInnerHTML={{ __html: b.html }} />
            : b.t === 'gallery' ? <Gallery key={i} images={b.images} label="ILE photo gallery" />
            : null,
          )}
          <div className="ilb-gallery-more">
            <h3>Hundreds more photos in the blog</h3>
            <p>Every summer diary is packed with photos from the road. Pick a year to browse:</p>
            <div className="ilb-chips">
              {years().filter((y) => y >= 2011).map((y) => <Link key={y} href={`/blog/year/${y}/`} className="ilb-chip">{y}</Link>)}
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
