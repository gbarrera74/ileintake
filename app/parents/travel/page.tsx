import type { Metadata } from 'next'
import Image from 'next/image'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'

export const metadata: Metadata = {
  title: 'Travel',
  description:
    'How students travel to Ireland — group flights from Logan Airport (BOS), counselors who meet connecting students, what to bring, and our Juniper Tours and Landmark Educational Tours travel partners.',
}

const STEPS = [
  { t: 'Group Flight from Logan (BOS)', d: 'Students fly round-trip together from Boston’s Logan Airport to Ireland, accompanied by ILE staff the entire way.' },
  { t: 'Connecting Students Are Met', d: 'Students with connecting flights into Logan are met after security by ILE counselors, escorted to the Aer Lingus terminal, and helped through check-in — and assisted again on the return.' },
  { t: 'Arrival & Transfers in Ireland', d: 'All ground transportation in Ireland is included. From the airport to each city and every tour, students travel together as a group.' },
  { t: 'The Return Home', d: 'Staff accompany students back through the airport on the return, reuniting them with connecting flights or family.' },
]
const BRING = [
  'A valid passport',
  'Proof of valid international health insurance',
  'A signed Participant & Parent Release',
  '$500–$700 in recommended spending money',
  'A debit/credit card (with your bank notified of travel)',
]

const PARTNERS = [
  {
    name: 'Juniper Tours',
    region: 'Our Premier European Partnership',
    logo: '/images/partners/juniper.png',
    url: 'https://junipertours.com/',
    phone: '877-774-3256',
    code: 'ILEPARENT',
    body: [
      'Juniper Tours is a boutique, custom tour operator specializing in Europe’s finest destinations. Each package includes accommodations, transportation, and day tours tailored to the traveler, with an emphasis on culturally immersive, authentic experiences that lean toward luxury.',
      'All of Juniper’s partners abroad are locally headquartered, owned, and operated, so every custom package gives back to the people who call your destination home. Parents of ILE students receive a special discount.',
    ],
  },
  {
    name: 'Landmark Educational Tours',
    region: 'Our Premier United States Partnership',
    logo: '/images/partners/landmark.png',
    url: 'https://landmarkeducationaltours.com/',
    phone: '888-886-2781',
    code: undefined,
    body: [
      'Landmark Educational Tours shares a passion for travel that helps others explore the landmarks of the world — an experiential education that stays with students long after they return.',
      'Landmark is committed to safe, memorable trips, with seasoned leaders who handle every detail for group trip organizers.',
    ],
  },
]

export default function TravelPage() {
  return (
    <main>
      <PageHero
        eyebrow="For Parents"
        title={<>Getting There, <em>Together</em></>}
        subtitle="From the moment students leave Logan Airport to the day they return, they travel as a supervised group — with staff at every step."
        image="/images/ile-logan-airport-group.jpg"
        breadcrumb={[{ label: 'For Parents', href: '/parents/' }, { label: 'Travel' }]}
      />

      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center" style={{ marginBottom: 48 }}>
          <span className="ile-eyebrow">How It Works</span>
          <h2 className="ile-h2">The Journey, Step by Step</h2>
        </div>
        <div className="ile-container">
          <div className="ilp-timeline">
            {STEPS.map((s, i) => (
              <div className="ilp-step" key={s.t}>
                <div className="ilp-step-num">{i + 1}</div>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ilp-split">
            <div className="ilp-split-body">
              <span className="ile-eyebrow">Before You Fly</span>
              <h2>What to Bring</h2>
              <p>A few essentials make travel day smooth. We send a full handbook with detailed packing guidance after enrollment.</p>
              <ul className="ilp-prose" style={{ marginTop: 8 }}>
                {BRING.map((b) => <li key={b}>{b}</li>)}
              </ul>
            </div>
            <div className="ilp-split-media">
              <Image src="/images/photo-8282.jpg" alt="ILE students ready to travel" width={900} height={600} sizes="(max-width: 900px) 100vw, 50vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          </div>
        </div>
      </section>

      <section className="ile-section ile-section--cream-deep">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">Make a Trip of It</span>
          <h2 className="ile-h2">Our Travel Partners</h2>
          <p className="ile-lead">Many families turn the program into a longer trip. Our partners design custom itineraries for ILE families. Any airfare difference from an itinerary change is the traveler’s responsibility.</p>
        </div>
        <div className="ile-container">
          <div className="ilp-grid-2 ilv-partners">
            {PARTNERS.map((p) => (
              <article key={p.name} className="ilm-card ilv-partner">
                <Image src={p.logo} alt={p.name} width={220} height={80} style={{ height: 56, width: 'auto' }} />
                <span className="ile-eyebrow">{p.region}</span>
                <h3>{p.name}</h3>
                {p.body.map((t) => <p key={t}>{t}</p>)}
                {p.code && <p className="ilv-code">ILE parent discount code: <strong>{p.code}</strong></p>}
                <p className="ilv-phone">Free travel consultation: <strong>{p.phone}</strong></p>
                <a href={p.url} target="_blank" rel="noopener noreferrer" className="ile-btn ile-btn--ghost">Take Me There</a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <CtaBand title="Have a Travel Question?" primary={{ label: 'Read the FAQ', href: '/parents/faq/' }} secondary={{ label: 'Contact Us', href: '/contact/' }} />
    </main>
  )
}
