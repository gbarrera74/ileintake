import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import ProgramDatesBanner from '@/components/ProgramDatesBanner'
import LeadForm from '@/components/home/LeadForm'
import SectionDivider from '@/components/SectionDivider'
import { SITE } from '@/lib/seo/schemas'
import { POSTS as ALL_POSTS } from '@/lib/blog/posts'
import TestimonialCard from '@/components/TestimonialCard'
import { STUDENTS as ALL_STUDENTS, PARENTS as ALL_PARENTS } from '@/lib/content/testimonials'

// Resolved against metadataBase (SITE_URL) → https://irishlifeexperience.com/
export const metadata: Metadata = {
  alternates: { canonical: '/' },
}

/* ── inline icons ── */
const I = {
  globe: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" /></svg>,
  heritage: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22V12M12 12c0-3 2-5 5-5M12 12c0-3-2-5-5-5M12 12c0-2 1-4 3-5M12 12c0-2-1-4-3-5" /><circle cx="12" cy="4" r="2" /></svg>,
  friends: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
  compass: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></svg>,
  arrow: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>,
  check: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>,
  play: <svg viewBox="0 0 24 24"><polygon points="7 5 19 12 7 19 7 5" /></svg>,
  phone: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" /></svg>,
  mail: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>,
}

const WHY = [
  { ico: I.globe, t: 'Discover a Different Culture', d: 'Learn the language, the cooking, the dancing, and the everyday rhythms of Irish life — from the inside.' },
  { ico: I.heritage, t: 'Explore Your Heritage', d: "Walk in your ancestors' footsteps and discover how they lived, worked, and played generations ago." },
  { ico: I.friends, t: 'Make Lifelong Friends', d: 'Journey alongside like-minded young people and form the kind of friendships that last a lifetime.' },
  { ico: I.compass, t: 'Experience Life Abroad', d: 'Grow in independence and confidence while seeing the beauty of the wider world for yourself.' },
]

const TRACKS = [
  { kicker: 'The Program', t: 'Be Inspired to Travel', d: 'Discover what makes our 25-day Irish summer so unforgettable.', href: '/programs/', img: '/images/photo-8282.jpg' },
  { kicker: 'Students', t: 'Create Lifelong Memories', d: 'See what awaits — the classes, the tours, and the friends.', href: '/students/', img: '/images/photo-1979.jpg' },
  { kicker: 'Parents', t: 'Book with Confidence', d: 'Safety, accommodations, and answers to every question.', href: '/parents/', img: '/images/photo-3301.jpg' },
  { kicker: 'Alumni', t: 'Connect & Give Back', d: 'Stay in touch and help the next generation discover Ireland.', href: '/alumni/', img: '/images/photo-2063.jpg' },
]

const CITIES = [
  { n: '01', city: 'Waterford', tag: "Ireland's Oldest City", d: 'Settle in at the Newtown School, a short walk from the historic city centre, and begin your immersion into Irish history and language.' },
  { n: '02', city: 'Dublin', tag: 'The Vibrant Capital', d: "Live at the King's Hospital and explore the capital — from a live match at Croke Park to the cobbled streets of the city centre." },
  { n: '03', city: 'Killarney', tag: 'Gateway to Kerry', d: 'Stay at the Gleneagle Apartments inside Killarney National Park — a stone’s throw from the Lakes, Muckross House, and Torc Waterfall.' },
  { n: '04', city: 'Galway', tag: 'Cultural Heart of the West', d: 'Stay near Eyre Square and venture to the Aran Islands to practice your Gaelic with native speakers.' },
]

// Real, verbatim reviews pulled from the shared testimonials data — never
// reword or re-attribute these. Six shown here; the rest live on /testimonials/.
const FEATURED_NAMES = ['Rowan M.', 'Eva L.', 'Cameron D.', 'Sean K.', 'Peggy L.', 'Amanda M.']
const TESTIMONIALS = FEATURED_NAMES
  .map((n) => [...ALL_STUDENTS, ...ALL_PARENTS].find((t) => t.name === n))
  .filter((t): t is NonNullable<typeof t> => Boolean(t))

// Featured on homepage — first three from the shared blog data (single source of truth)
const POSTS = ALL_POSTS.slice(0, 3)

const PARTNERS = [
  { src: '/images/partners/iaci.png', alt: 'Irish American Cultural Institute' },
  { src: '/images/partners/goblue.png', alt: 'Go Blue Tours' },
  { src: '/images/partners/juniper.png', alt: 'Juniper Tours' },
  { src: '/images/partners/landmark.png', alt: 'Landmark Educational Tours' },
  { src: '/images/partners/goinspired.png', alt: 'Go Inspired' },
  { src: '/images/partners/irishamericansociety.png', alt: 'Irish American Society' },
  { src: '/images/partners/quest.png', alt: 'Quest' },
  { src: '/images/partners/everblue.png', alt: 'EverBlue Tours' },
]

export default function Home() {
  return (
    <main>
      {/* ── HERO ── */}
      <section className="ilm-hero">
        <Image className="ilm-hero-img ilm-hero-img--right" src="/images/hero-cliffs.webp" alt="ILE students gathered on a clifftop above the Atlantic" fill priority sizes="100vw" />
        <div className="ilm-hero-inner">
          <div className="ilm-hero-content">
            <span className="ile-script">Céad Míle Fáilte</span>
            <h1>The Irish Summer of <em>a Lifetime</em></h1>
            <p className="ilm-hero-sub">
              A 25-day cultural adventure across Waterford, Dublin, Killarney &amp; Galway — where North American
              high schoolers discover Ireland&apos;s heritage, make lifelong friends, and grow in confidence.
            </p>
            <div className="ilm-hero-actions">
              <Link href="/apply/#application" className="ile-btn ile-btn--gold">Apply Now</Link>
              <Link href="/programs/" className="ile-btn ile-btn--outline-light">Explore the Program {I.arrow}</Link>
            </div>
            <div className="ilm-hero-trust">
              Trusted by families across the US &amp; Canada since 1998
            </div>
          </div>
        </div>
        <div className="ilm-scroll">Scroll<span /></div>
      </section>

      {/* ── STAT BAND ── */}
      <section className="ilm-stats">
        <div className="ilm-stats-row">
          <div className="ilm-stat"><div className="ilm-stat-num">Since 1998</div><div className="ilm-stat-label">Trusted Experience</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">25 Days</div><div className="ilm-stat-label">In Ireland</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">4 Bases</div><div className="ilm-stat-label">Waterford · Dublin · Killarney · Galway</div></div>
          <div className="ilm-stat"><div className="ilm-stat-num">All-Inclusive</div><div className="ilm-stat-label">Airfare to Activities</div></div>
        </div>
      </section>

      <ProgramDatesBanner />

      {/* ── WHY US ── */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <SectionDivider />
          <span className="ile-eyebrow">Why Choose ILE</span>
          <h2 className="ile-h2">More Than a Trip — A Transformation</h2>
          <p className="ile-lead">Every summer, students return home changed: more curious, more capable, and more connected to a culture and a community an ocean away.</p>
          <div className="ilm-why-grid">
            {WHY.map((c) => (
              <div className="ilm-card" key={c.t}>
                <div className="ilm-card-ico">{c.ico}</div>
                <h3>{c.t}</h3>
                <p>{c.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── INTRO ── */}
      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ilm-intro-grid">
            <div className="ilm-intro-media">
              <Image src="/images/photo-8282.jpg" alt="A group of ILE students by the Irish coast" width={1200} height={800} sizes="(max-width: 900px) 100vw, 50vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div className="ilm-intro-badge"><strong>25</strong><span>Days of Adventure</span></div>
            </div>
            <div className="ilm-intro-body">
              <span className="ile-eyebrow">Welcome to Ireland</span>
              <div className="ile-script">Céad Míle Fáilte</div>
              <h2>A Hundred Thousand Welcomes</h2>
              <p>
                The Irish Life Experience is a study-abroad program in Ireland offered to high school students.
                During the summer, students are introduced to Ireland&apos;s magical landscape and rich heritage
                through a variety of workshops, classes, and tours. Emphasizing culture, education, travel, safety,
                and fun, our program ensures a unique and unforgettable journey for every student.
              </p>
              <div className="ilm-intro-feats">
                {['Culture', 'Education', 'Travel', 'Safety', 'Fun'].map((f) => (
                  <div className="ilm-intro-feat" key={f}>{I.check} {f}</div>
                ))}
              </div>
              <Link href="/programs/" className="ile-btn ile-btn--primary">Discover the Program {I.arrow}</Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── AUDIENCE TRACKS ── */}
      <section className="ile-section ile-section--cream-deep">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">Find Your Path</span>
          <h2 className="ile-h2">Something for Everyone on the Journey</h2>
          <p className="ile-lead">Whether you&apos;re a curious student, a thoughtful parent, or a proud alum, there&apos;s a place for you here.</p>
          <div className="ilm-tracks-grid">
            {TRACKS.map((t) => (
              <Link href={t.href} className="ilm-track ilm-track--photo" key={t.kicker}>
                <div className="ilm-track-photo"><Image src={t.img} alt={t.kicker} width={640} height={400} sizes="(max-width: 900px) 100vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                <div className="ilm-track-content">
                  <div className="ilm-track-kicker">{t.kicker}</div>
                  <h3>{t.t}</h3>
                  <p>{t.d}</p>
                  <span className="ilm-track-arrow">Learn more {I.arrow}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── THREE CITIES ── */}
      <section className="ile-section ile-section--forest">
        <div className="ile-container ile-center">
          <SectionDivider tone="dark" />
          <span className="ile-eyebrow">Four Home Bases, One Summer</span>
          <h2 className="ile-h2">Waterford · Dublin · Killarney · Galway</h2>
          <p className="ile-lead">Students rotate through four Irish home bases, each with its own character, history, and home away from home.</p>
          <div className="ilm-cities-grid">
            {CITIES.map((c) => (
              <div className="ilm-city" key={c.city}>
                <div className="ilm-city-num">{c.n}</div>
                <h3>{c.city}</h3>
                <div className="ilm-city-tag">{c.tag}</div>
                <p>{c.d}</p>
              </div>
            ))}
          </div>
          <div className="ilm-cities-path">Waterford <span>→</span> Dublin <span>→</span> Killarney <span>→</span> Galway</div>
        </div>
      </section>

      {/* ── VIDEO ── */}
      <section className="ile-section ile-section--white">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">Press Play</span>
          <h2 className="ile-h2">Our Magical Video</h2>
          <p className="ile-lead">See the laughter, the landscapes, and the life-changing moments — straight from an ILE summer.</p>
          <div className="ilm-video-frame">
            <Image src="/images/photo-8282.jpg" alt="ILE students in Ireland" fill sizes="(max-width: 1220px) 100vw, 1220px" />
            <a className="ilm-video-play" href={SITE.social.facebook} target="_blank" rel="noopener noreferrer" aria-label="Watch the ILE video">
              <span>{I.play}</span>
            </a>
          </div>
        </div>
      </section>

      {/* ── TESTIMONIALS ── */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">What People Say About Us</span>
          <h2 className="ile-h2">Loved by Students &amp; Parents Alike</h2>
          <div className="ilm-tst-grid" style={{ textAlign: 'left' }}>
            {TESTIMONIALS.map((t) => (
              <TestimonialCard key={`${t.name}-${t.year}`} t={t} />
            ))}
          </div>
          <div style={{ marginTop: 44 }}>
            <Link href="/testimonials/" className="ile-btn ile-btn--ghost">See More Testimonials {I.arrow}</Link>
          </div>
        </div>
      </section>

      {/* ── GALLERY ── */}
      <section className="ile-section ile-section--cream-deep">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">Our Latest Moments</span>
          <h2 className="ile-h2">Snapshots From an ILE Summer</h2>
          <p className="ile-lead">Real students, real friendships, real Ireland — follow along on Instagram for more.</p>
        </div>
        <div className="ile-container">
          <div className="ilm-gallery">
            <div className="ilm-gallery-item ilm-gallery-item--wide"><Image src="/images/ile-kylemore-abbey-group.jpg" alt="The ILE group at Kylemore Abbey" width={1600} height={900} sizes="(max-width: 900px) 100vw, 50vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div className="ilm-gallery-item ilm-gallery-item--tall"><Image src="/images/photo-1749.jpg" alt="Two students laughing in the Irish rain" width={800} height={1200} sizes="(max-width: 900px) 100vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div className="ilm-gallery-item ilm-gallery-item--tall"><Image src="/images/photo-1979.jpg" alt="Friends lying in a circle on the grass" width={800} height={1200} sizes="(max-width: 900px) 100vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div className="ilm-gallery-item"><Image src="/images/ile-giants-causeway-group.jpg" alt="ILE students at the Giant's Causeway" width={800} height={600} sizes="(max-width: 900px) 100vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div className="ilm-gallery-item"><Image src="/images/photo-2063.jpg" alt="Two ILE students smiling together" width={800} height={600} sizes="(max-width: 900px) 100vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
          </div>
          <div className="ile-center" style={{ marginTop: 40 }}>
            <a href={SITE.social.instagram} target="_blank" rel="noopener noreferrer" className="ile-btn ile-btn--ghost">Follow on Instagram</a>
          </div>
        </div>
      </section>

      {/* ── BLOG ── */}
      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ile-center">
            <span className="ile-eyebrow">From the Blog</span>
            <h2 className="ile-h2">Our Latest News</h2>
            <p className="ile-lead">Meet the team, follow this summer&apos;s adventures, and get a feel for the ILE family.</p>
          </div>
          <div className="ilm-blog-grid">
            {POSTS.map((p) => (
              <Link href={`/blog/${p.slug}/`} className="ilm-post" key={p.slug}>
                <div className="ilm-post-img"><Image src={p.cover} alt={p.title} width={800} height={520} sizes="(max-width: 900px) 100vw, 33vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                <div className="ilm-post-body">
                  <div className="ilm-post-date">{p.date}</div>
                  <h3>{p.title}</h3>
                  <p>{p.excerpt}</p>
                  <span className="ilm-post-more">Read more {I.arrow}</span>
                </div>
              </Link>
            ))}
          </div>
          <div className="ile-center" style={{ marginTop: 44 }}>
            <Link href="/blog/" className="ile-btn ile-btn--ghost">View More {I.arrow}</Link>
          </div>
        </div>
      </section>

      {/* ── PARTNERS ── */}
      <section className="ile-section ile-section--cream-deep ile-section--tight">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">In Good Company</span>
          <h2 className="ile-h2" style={{ fontSize: 'clamp(24px,3vw,34px)' }}>Our Trusted Partners</h2>
          <div className="ilm-partners-row">
            {PARTNERS.map((p) => (
              <div className="ilm-partner" key={p.alt}>
                <Image src={p.src} alt={p.alt} width={150} height={80} style={{ maxWidth: '100%', height: 'auto', objectFit: 'contain' }} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── LEAD FORM ── */}
      <section className="ile-section ile-section--forest">
        <div className="ile-container">
          <div className="ilm-lead-grid">
            <div className="ilm-lead-body">
              <span className="ile-script">Let&apos;s Talk</span>
              <h2>Speak With Our Dedicated Team</h2>
              <p>Have questions about the program, pricing, or what your student&apos;s summer will look like? We&apos;d love to help — reach out and a real person will get back to you.</p>
              <div className="ilm-lead-contact">
                <a href={`tel:${SITE.phone}`}><span className="ic">{I.phone}</span> {SITE.phoneDisplay}</a>
                <a href={`mailto:${SITE.email}`}><span className="ic">{I.mail}</span> {SITE.email}</a>
              </div>
            </div>
            <LeadForm />
          </div>
        </div>
      </section>
    </main>
  )
}
