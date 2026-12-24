import type { Metadata } from 'next'
import PageHero from '@/components/PageHero'
import Link from 'next/link'
import Image from 'next/image'
import ToursExplorer, { type ExplorerCounty } from '@/components/ToursExplorer'
import { TOURS, type Tour } from '@/lib/tours'
import { COUNTIES, getDestination } from '@/lib/blog/taxonomy'
import { postsInPlace } from '@/lib/blog/posts'

export const metadata: Metadata = {
  alternates: { canonical: '/students/tours/' },
  title: 'Tours and Excursions',
  description:
    'From the Cliffs of Moher and the Aran Islands to a live match at Croke Park and the Giant\'s Causeway — explore all 40+ guided tours and excursions of the Irish Life Experience, county by county.',
}

/** Blog stories from a tour's destination, if any. */
function storiesFor(tour: Tour) {
  const d = tour.destination ? getDestination(tour.destination) : undefined
  const n = d ? postsInPlace(d.slug).length : 0
  return d && n > 0 ? { href: `/blog/place/${d.slug}/`, label: `${n} ${n === 1 ? 'story' : 'stories'} from ${d.label}` } : undefined
}

const tour = (name: string) => TOURS.find((t) => t.name === name)!

// Better photos than the blog defaults for a couple of counties.
const COUNTY_IMAGE: Record<string, string> = {
  kilkenny: '/images/programs-hero-kilkenny-castle.jpg',
  kerry: '/images/parents-hero-killarney-group.jpg',
}

const counties: ExplorerCounty[] = COUNTIES
  .map((c) => ({
    slug: c.slug,
    short: c.short,
    label: c.label,
    province: c.province,
    description: c.description,
    image: COUNTY_IMAGE[c.slug] ?? c.image,
    tours: TOURS.filter((t) => t.county === c.slug).map((t) => ({ name: t.name, short: t.short, long: t.long, stories: storiesFor(t) })),
  }))
  .filter((c) => c.tours.length)

const PROVINCES = new Set(counties.map((c) => c.province)).size

// The photo mosaic: the big-ticket days, mostly with real ILE group photos.
const MOSAIC: { tour: Tour; county: string; image: string; alt?: string; area: string }[] = [
  { tour: tour('Cliffs of Moher'), county: 'County Clare', image: '/images/tours-cliffs-of-moher.jpg', alt: 'The Cliffs of Moher above the Atlantic on a sunny day', area: 'a' },
  { tour: tour("Giant's Causeway"), county: 'County Antrim', image: '/images/ile-giants-causeway-group.jpg', area: 'b' },
  { tour: tour('Croke Park Match'), county: 'Dublin', image: '/images/ile-croke-park.jpg', area: 'c' },
  { tour: tour('Kylemore Abbey'), county: 'Connemara, Galway', image: '/images/ile-kylemore-abbey-group.jpg', area: 'd' },
]
const ARAN = tour('Aran Islands')
const ARAN_STORIES = storiesFor(ARAN)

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

      <section className="ilm-stats">
        <div className="ilm-stats-row">
          <div className="ilm-stat"><div className="ilm-stat-num">{TOURS.length}</div><div className="ilm-stat-label">Tours &amp; Excursions</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">{counties.length}</div><div className="ilm-stat-label">Counties</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">All {PROVINCES}</div><div className="ilm-stat-label">Provinces, North &amp; South</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">25</div><div className="ilm-stat-label">Days on the Road</div></div>
        </div>
      </section>

      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ile-center">
            <span className="ile-eyebrow">Marquee Moments</span>
            <h2 className="ile-h2">The Days They&apos;ll Talk About for Years</h2>
          </div>
          <div className="ilt-mosaic">
            {MOSAIC.map(({ tour: t, county, image, alt, area }) => {
              const stories = storiesFor(t)
              const inner = (
                <>
                  <Image src={image} alt={alt ?? `ILE students at ${t.name}`} fill sizes={area === 'a' ? '(max-width: 900px) 100vw, 50vw' : '(max-width: 900px) 100vw, 25vw'} style={{ objectFit: 'cover' }} />
                  <div className="ilt-tile-body">
                    <span className="ilt-tile-kicker">{county}</span>
                    <h3>{t.name}</h3>
                    <p>{t.short}</p>
                    {stories && <span className="ilt-tile-link">{stories.label} →</span>}
                  </div>
                </>
              )
              return stories
                ? <Link key={t.name} href={stories.href} className={`ilt-tile ilt-tile--${area}`}>{inner}</Link>
                : <div key={t.name} className={`ilt-tile ilt-tile--${area}`}>{inner}</div>
            })}
            <div className="ilt-tile ilt-tile--e">
              <Image src="/images/tours-aran-islands.jpg" alt="Walking the clifftop on the Aran Islands, with the Atlantic beyond" fill sizes="(max-width: 900px) 100vw, 25vw" style={{ objectFit: 'cover', objectPosition: '50% 40%' }} />
              <div className="ilt-tile-body">
                <span className="ilt-tile-kicker">{ARAN.name}, Galway</span>
                <h3>Sail to the Edge of Europe</h3>
                <p>{ARAN.short}</p>
                {ARAN_STORIES && <Link href={ARAN_STORIES.href} className="ilt-tile-link">{ARAN_STORIES.label} →</Link>}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ile-center">
            <span className="ile-eyebrow">And So Much More</span>
            <h2 className="ile-h2">Every Stop on the Map</h2>
            <p className="ile-lead">Pick a county to see where you&apos;ll go — tap any tour for the full story.</p>
          </div>
          <ToursExplorer counties={counties} />
        </div>
      </section>

    </main>
  )
}
