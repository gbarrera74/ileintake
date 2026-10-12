import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import PageHero from '@/components/PageHero'

export const metadata: Metadata = {
  alternates: { canonical: '/students/classes/' },
  title: 'Classes',
  description:
    'The Irish Life Experience curriculum: Gaelic language, Irish history, Irish-American history, Irish studies, literature, dance, and drama — taught where it all happened.',
}

const ARROW = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>
const CHECK = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>

type Subject = { name: string; hours: string; d: string; topics?: string[]; topicsLabel?: string }

const CORE: Subject[] = [
  { name: 'Gaelic Language', hours: '8 Hours', d: "Study basic Irish language, grammar, and vocabulary — then hear Gaelic spoken firsthand on your journey, especially on the Aran Islands where it's still the first language." },
  { name: 'Irish History', hours: '8 Hours', d: 'Discover how Ireland and its culture were formed, from Pre-Celtic Ireland (c. 2500 BC) through the path to independence (1916–1922) — including Catholic Emancipation, the Famine, and emigration.',
    topics: ['Pre-Celtic Ireland (c. 2500 BC)', 'Early Christian Ireland to the Vikings (c. 458–900)', 'The Normans and Ireland (c. 1200–1400)', 'Daniel O’Connell and Catholic Emancipation', 'The English and the Anglo-Irish in Ireland', 'The Famine and Emigration (c. 1850)', 'From Rising to Independence (c. 1916–1922)'] },
  { name: 'Irish-American History', hours: '8 Hours', d: 'Learn how the Irish helped build American settlements and how that legacy still shapes American culture — from Ulster emigration to the Famine years and beyond.',
    topics: ['Ulster Men and Women Emigrate to the Colonies (c. 1750)', 'The Famine and Mass Emigration (c. 1860–1900)', 'The Irish and the Towns: New York, Boston, Chicago', '“From Shanty to Lace Curtains”: the Irish Join the Middle Classes', 'Irish Contributions to the United States', 'Famous Irish Men and Women'] },
  { name: 'Irish Literature', hours: '8 Hours', d: 'A study of Ireland’s writers, playwrights, and poets.', topicsLabel: 'Writers you’ll read',
    topics: ['Paul Durcan', 'Brian Friel', 'Seamus Heaney', 'James Joyce', 'Hugh Leonard', 'Frank O’Connor', 'Liam O’Flaherty', 'J.M. Synge', 'Oscar Wilde', 'W.B. Yeats'] },
  { name: 'Irish Studies', hours: '8 Hours', d: 'Explore Ireland’s currency, education, genealogy, and geography — plus the European community, law, media, politics, and social concerns.' },
]

const CREATIVE: Subject[] = [
  { name: 'Irish Folk Dance', hours: '5 Hours', d: 'Learn, participate in, and enjoy the traditional folk dances of Ireland.' },
  { name: 'Drama', hours: '5 Hours', d: 'A study of contemporary Irish drama. In groups, students study an assigned historical Irish figure, write a limerick, and prepare a creative group performance.' },
]

const TOTAL_HOURS = [...CORE, ...CREATIVE].reduce((n, c) => n + parseInt(c.hours, 10), 0)

const NEXT = [
  { kicker: 'Do', t: 'Workshops', d: 'Hurling, Gaelic football, tin whistle, soda bread, Celtic crafts and more — get off the sidelines.', href: '/students/workshops/', img: '/images/ile-hurling-workshop.jpg' },
  { kicker: 'Explore', t: 'Tours', d: 'From Croke Park to the Aran Islands — guided excursions across the island.', href: '/students/tours/', img: '/images/ile-kylemore-abbey-group.jpg' },
]

export default function ClassesPage() {
  return (
    <main>
      <PageHero
        eyebrow="For Students"
        title={<>Classes That Bring Ireland <em>to Life</em></>}
        subtitle="Mornings of engaging, hands-on classes — then afternoons exploring the very places the lessons describe. This isn't a classroom; it's a country."
        image="/images/classes-hero-ruin-group.jpg"
        lightOverlay
        className="ilc-hero"
        breadcrumb={[{ label: 'For Students', href: '/students/' }, { label: 'Classes' }]}
      />

      <section className="ilm-stats">
        <div className="ilm-stats-row">
          <div className="ilm-stat"><div className="ilm-stat-num">{CORE.length + CREATIVE.length}</div><div className="ilm-stat-label">Subjects</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">{TOTAL_HOURS}</div><div className="ilm-stat-label">Class Hours</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">Mornings</div><div className="ilm-stat-label">In the Classroom</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">Afternoons</div><div className="ilm-stat-label">Out Exploring</div></div>
        </div>
      </section>

      {/* intro */}
      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ilm-intro-grid">
            <div className="ilm-intro-media">
              <Image src="/images/ile-newtown-school.jpg" alt="ILE students working together in a classroom in Ireland" width={1200} height={900} sizes="(max-width: 900px) 100vw, 50vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div className="ilm-intro-badge"><strong>{TOTAL_HOURS}</strong><span>Hours of Class</span></div>
            </div>
            <div className="ilm-intro-body">
              <span className="ile-eyebrow">Learning in Ireland</span>
              <h2>Learn It in the Morning. Live It in the Afternoon.</h2>
              <p>
                Classes on the Irish Life Experience are taught where it all happened. You&apos;ll study Gaelic, then hear
                it spoken on the Aran Islands. You&apos;ll learn Ireland&apos;s history and read its writers, then spend your
                afternoons out exploring the country itself.
              </p>
              <div className="ilm-intro-feats">
                {['Language, history, literature, and culture', 'Folk dance and drama you take part in', 'Classes in the morning, exploring in the afternoon'].map((f) => (
                  <div className="ilm-intro-feat" key={f}>{CHECK} {f}</div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* core subjects */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">The Curriculum</span>
          <h2 className="ile-h2">Core Subjects</h2>
          <p className="ile-lead">Five subjects that give you the language, history, and stories behind everything you&apos;ll see.</p>
          <div className="ilc-subjects">
            {CORE.map((c, i) => (
              <article className="ilc-subject" key={c.name}>
                <div className="ilc-subject-head">
                  <div className="ilc-subject-num">{String(i + 1).padStart(2, '0')}</div>
                  <div>
                    <h3>{c.name}</h3>
                    <span className="ilc-hours">{c.hours}</span>
                  </div>
                </div>
                <div className="ilc-subject-body">
                  <p>{c.d}</p>
                  {c.topics && (
                    <details className="ilc-more">
                      <summary>{c.topicsLabel ?? 'What you’ll cover'} ({c.topics.length})</summary>
                      <ul className="ilc-chips">
                        {c.topics.map((t) => <li key={t}>{t}</li>)}
                      </ul>
                    </details>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* creative classes */}
      <section className="ile-section ile-section--forest">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">On Your Feet</span>
          <h2 className="ile-h2">Creative Classes</h2>
          <p className="ile-lead">Less note-taking, more doing — dance and drama you take part in.</p>
          <div className="ilc-creative-grid">
            {CREATIVE.map((c, i) => (
              <div className="ilm-city" key={c.name}>
                <div className="ilm-city-num">{String(CORE.length + i + 1).padStart(2, '0')}</div>
                <h3>{c.name} <span className="ilc-hours">{c.hours}</span></h3>
                <p>{c.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* lessons come alive */}
      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ilp-split ilp-split--reverse">
            <div className="ilp-split-media">
              <Image src="/images/ile-waterford-walking-tour.jpg" alt="ILE students on a guided walking tour by the water in Waterford" width={1200} height={900} sizes="(max-width: 900px) 100vw, 50vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <div className="ilp-split-body">
              <span className="ile-eyebrow">Beyond the Classroom</span>
              <h2>Where the Lessons Come Alive</h2>
              <p>Once class is out, the country becomes the classroom. Guided tours take you to the castles, cities, and coastlines you&apos;ve just read about, so history stops being something on a page.</p>
              <Link href="/students/tours/" className="ile-btn ile-btn--primary">See the Tours {ARROW}</Link>
            </div>
          </div>
        </div>
      </section>

      {/* keep exploring */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">Keep Exploring</span>
          <h2 className="ile-h2">There&apos;s More to Your Summer</h2>
          <div className="ilc-next-grid">
            {NEXT.map((t) => (
              <Link href={t.href} className="ilm-track ilm-track--photo" key={t.t}>
                <div className="ilm-track-photo"><Image src={t.img} alt={t.t} width={640} height={400} sizes="(max-width: 900px) 100vw, 430px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                <div className="ilm-track-content">
                  <div className="ilm-track-kicker">{t.kicker}</div>
                  <h3>{t.t}</h3>
                  <p>{t.d}</p>
                  <span className="ilm-track-arrow">Learn more {ARROW}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
