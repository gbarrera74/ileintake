import type { Metadata } from 'next'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'
import Link from 'next/link'
import { TOURS, type Tour } from '@/lib/tours'
import { COUNTIES, getDestination } from '@/lib/blog/taxonomy'
import { postsInPlace } from '@/lib/blog/posts'

export const metadata: Metadata = {
  title: 'Tours & Excursions',
  description:
    'From the Cliffs of Moher and the Aran Islands to a live match at Croke Park and the Giant\'s Causeway — explore all 40+ guided tours and excursions of the Irish Life Experience, county by county.',
}

const byCounty = COUNTIES
  .map((c) => ({ ...c, tours: TOURS.filter((t) => !t.featured && t.county === c.slug) }))
  .filter((c) => c.tours.length)

/** Teaser, the full description behind "Read more", and a link to blog stories from there. */
function TourText({ tour }: { tour: Tour }) {
  const d = tour.destination ? getDestination(tour.destination) : undefined
  const n = d ? postsInPlace(d.slug).length : 0
  return (
    <>
      <p className="ilt-short">{tour.short}</p>
      <details className="ilt-more">
        <summary>Read more</summary>
        <p>{tour.long}</p>
      </details>
      {d && n > 0 && <Link href={`/blog/place/${d.slug}/`} className="ilt-stories">{n} {n === 1 ? 'story' : 'stories'} from {d.label} →</Link>}
    </>
  )
}

export default function ToursPage() {
  return (
    <main>
      <PageHero
        eyebrow="For Students"
        title={<>The Whole Island Is Your <em>Classroom</em></>}
        subtitle="Castles and cliffs, museums and matches, ancient sites and seaside villages — guided tours and excursions woven through all 25 days."
        image="/images/ile-cliffs-of-moher-group.jpg"
        breadcrumb={[{ label: 'For Students', href: '/students/' }, { label: 'Tours' }]}
      />

      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">Marquee Moments</span>
          <h2 className="ile-h2">Trips You&apos;ll Never Forget</h2>
          <div className="ilp-grid-4" style={{ marginTop: 44 }}>
            {TOURS.filter((t) => t.featured).map((t) => (
              <div className="ilm-card ilt-card" key={t.name}>
                <h3 style={{ fontSize: 19, marginBottom: 8 }}>{t.name}</h3>
                <TourText tour={t} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="ile-section ile-section--white">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">And So Much More</span>
          <h2 className="ile-h2">Every Stop on the Map</h2>
          <p className="ile-lead">The excursions and admissions included throughout the program, county by county. Open any tour for the full story, or read what students wrote about it on the blog.</p>
          <nav className="ilb-chips ilt-jump" aria-label="Jump to a county">
            {byCounty.map((c) => <a key={c.slug} href={`#${c.slug}`} className="ilb-chip ilb-chip--place">{c.short}<span className="ilb-chip-n">{c.tours.length}</span></a>)}
          </nav>
        </div>
        <div className="ile-container">
          {byCounty.map((c) => (
            <section key={c.slug} id={c.slug} className="ilt-county" aria-labelledby={`${c.slug}-h`}>
              <h3 id={`${c.slug}-h`} className="ilb-province-h"><span>{c.label}</span></h3>
              <div className="ilp-grid-3 ilt-grid">
                {c.tours.map((t) => (
                  <div key={t.name} className="ilt-item">
                    <h4>{t.name}</h4>
                    <TourText tour={t} />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <CtaBand title="Your Adventure Is Waiting" />
    </main>
  )
}
