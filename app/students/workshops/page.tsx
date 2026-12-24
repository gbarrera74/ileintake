import type { Metadata } from 'next'
import Link from 'next/link'
import PageHero from '@/components/PageHero'

export const metadata: Metadata = {
  alternates: { canonical: '/students/workshops/' },
  title: 'Workshops',
  description:
    'Hands-on Irish workshops — Gaelic football and hurling, traditional music and dance, baking soda bread and boxty, Celtic crafts, and guided city walking tours.',
}

const GROUPS = [
  {
    title: 'Sport',
    blurb: "Try Ireland's native games for yourself. In Waterford, students also visit Peter Flanagan's hurley workshop in Knockenduff to see a hurley made by hand, and most bring one home.",
    items: ['Gaelic Football', 'Hurling', 'Advanced Irish Dance'],
  },
  {
    title: 'Music and Dance',
    blurb: 'Learn to read simple music and play well-known Irish tunes on the tin whistle. By the end of the session the whole group plays a song together. Then join a traditional Irish music session.',
    items: ['Irish Music Session', 'Tin Whistle'],
  },
  {
    title: 'Food and Baking',
    blurb: 'Bake the staples of an Irish kitchen: Soda bread, scones, and boxty, the traditional Irish potato pancake.',
    items: ['Soda Bread', 'Scones', 'Boxty'],
  },
  {
    title: 'Craft',
    blurb: "Design Celtic cards and frames, make a t-shirt for your Irish county, and weave a St. Brigid's cross, a symbol of protection hung in Irish homes.",
    items: ['Celtic Cards', 'Celtic Frames', 'County T-Shirts', "St. Brigid's Cross"],
  },
  {
    title: 'Culture and Walking Tours',
    blurb: "Walk the streets of Dublin and Waterford's Viking Triangle, and learn the history of the Troubles, the conflict in Northern Ireland that shaped modern Ireland.",
    items: ['Dublin Walking Tour', 'Waterford Walking Tour', 'The Troubles'],
  },
]

export default function WorkshopsPage() {
  return (
    <main>
      <PageHero
        eyebrow="For Students"
        title={<>Get Off the Sidelines &amp; <em>Dive In</em></>}
        subtitle="Workshops are where Irish culture becomes hands-on — swing a hurley, bake soda bread, learn the tin whistle, and craft a St. Brigid's cross. Every student completes at least three."
        image="/images/ile-hurling-workshop.jpg"
        breadcrumb={[{ label: 'For Students', href: '/students/' }, { label: 'Workshops' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div style={{ maxWidth: 760, marginBottom: 40 }}>
            <h2 className="ile-h2">How Workshops Fit the Day</h2>
            <p>
              Mornings on the Irish Life Experience are for <Link href="/students/classes/">classes</Link>. Afternoons are for{' '}
              <Link href="/students/tours/">tours</Link>, workshops, or supervised free time in town. Workshops are where students stop
              watching Irish culture and start doing it. Every student completes at least three.
            </p>
          </div>
          {GROUPS.map((g) => (
            <div key={g.title} style={{ marginBottom: 40 }}>
              <span className="ile-eyebrow" style={{ marginBottom: 12, display: 'inline-flex' }}>{g.title}</span>
              <p style={{ maxWidth: 760, marginBottom: 18 }}>{g.blurb}</p>
              <div className="ilp-grid-3">
                {g.items.map((w) => (
                  <div className="ilm-card" key={w} style={{ padding: '26px 24px', display: 'flex', alignItems: 'center', gap: 14 }}>
                    <span style={{ width: 12, height: 12, borderRadius: 4, background: 'linear-gradient(140deg, var(--ile-green), var(--ile-gold))', flexShrink: 0 }} />
                    <h3 style={{ fontSize: 18 }}>{w}</h3>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}
