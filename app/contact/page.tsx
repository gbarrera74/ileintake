import type { Metadata } from 'next'
import Image from 'next/image'
import PageHero from '@/components/PageHero'
import ContactForm from '@/components/ContactForm'
import Link from 'next/link'
import { SITE } from '@/lib/seo/schemas'
import { PROGRAM } from '@/lib/program'

export const metadata: Metadata = {
  alternates: { canonical: '/contact/' },
  title: 'Contact Us',
  description:
    'Get in touch with the Irish Life Experience. Book a call with founder Taryn Harrison, call 855-IRISH-LIFE, e-mail info@irishlifeexperience.com, or send us a message. A real person will reply.',
}

// Quick answers to what families usually call about. Facts mirror /parents/faq/
// and /programs/; prices stay on /programs/ so they live in one place.
const QUICK = [
  {
    q: 'When is the next program?',
    a: `${PROGRAM.label}: ${PROGRAM.days} days in Ireland, flying out together from Boston Logan (BOS). Students live in four home bases: Waterford, Dublin, Killarney, and Galway.`,
    href: '/programs/', link: 'See the Program',
  },
  {
    q: 'Who can apply?',
    a: 'Students who have finished eighth grade, up through those finishing high school, typically ages 14 to 18. The application includes a teacher and a counselor recommendation and a transcript. The final deadline is April 1.',
    href: '/apply/', link: 'How to Apply',
  },
  {
    q: 'What does it cost?',
    a: 'One all-inclusive price covers round-trip airfare from Boston, 24 nights of room and board, all classes and workshops, ground transportation, and tours. Applying and paying before January 1 locks in the early rate.',
    href: '/programs/', link: 'View Pricing',
  },
  {
    q: 'How do you keep students safe?',
    a: 'Coordinators, counselors, and teachers supervise students for the whole program, with a Staff member on duty at all times and a typical student-to-Staff ratio of 7:1. Every night ends with a bed check at 10:45 PM.',
    href: '/parents/', link: 'For Parents',
  },
  {
    q: 'Can we talk to a past family?',
    a: 'Yes. Our alumni are our best advocates, and we can put you in touch with past students and parents for first-hand answers.',
    href: '/alumni/', link: 'Meet Our Alumni',
  },
]

function Pin() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z" /><circle cx="12" cy="10" r="3" /></svg> }
function Phone() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" /></svg> }
function Mail() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg> }

export default function ContactPage() {
  return (
    <main>
      <PageHero
        eyebrow="Contact"
        title={<>Get in <em>Touch</em></>}
        subtitle="Have a question about the program, pricing, or what your student's summer will look like? Book a Call with Taryn or send us a message."
        image="/images/ile-blarney-castle-group.jpg"
        breadcrumb={[{ label: 'Contact' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className={SITE.consultationUrl ? 'ilc-grid' : 'ilm-lead-grid'}>
            {SITE.consultationUrl && (
              // Taryn's Google Calendar appointment schedule, embedded (`gv=true` is Google's embed mode).
              <div className="ilc-book" id="book-a-call">
                <div className="ilc-book-head">
                  <Image className="ilc-book-photo" src="/images/team-taryn-harrison.png" alt="Taryn Harrison" width={297} height={313} />
                  <div>
                    <span className="ile-eyebrow">Talk to the Founder</span>
                    <h2>Book a Call with Taryn</h2>
                    <p>Taryn Harrison has taken high school students to Ireland for over 25 years. Pick a time for a free 30-minute video call and ask her anything: Safety, the itinerary, cost, or whether ILE is right for your student.</p>
                  </div>
                </div>
                <iframe
                  className="ilc-book-cal"
                  src={`${SITE.consultationUrl}?gv=true`}
                  title="Book a Call with Taryn Harrison"
                  loading="lazy"
                />
                <p className="ilc-book-note">
                  Calendar not loading? <a href={SITE.consultationUrl} target="_blank" rel="noopener noreferrer">Open Taryn&apos;s Booking Page</a>
                </p>
              </div>
            )}
            <ContactForm />
          </div>

          <div className="ilc-reach">
            <a className="ilc-reach-item" href={`tel:${SITE.phone}`}>
              <span className="ic"><Phone /></span>
              <span><span className="lbl">Call Us</span><span className="val">{SITE.phoneDisplay}</span></span>
            </a>
            <a className="ilc-reach-item" href={`mailto:${SITE.email}`}>
              <span className="ic"><Mail /></span>
              <span><span className="lbl">E-mail Us</span><span className="val">{SITE.email}</span></span>
            </a>
            <div className="ilc-reach-item">
              <span className="ic"><Pin /></span>
              <span><span className="lbl">Visit Us</span><span className="val">{SITE.address.street}, {SITE.address.city}, {SITE.address.region} {SITE.address.postalCode}</span></span>
            </div>
          </div>
        </div>
      </section>

      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <h2 className="ile-h2 ile-center">Quick Answers</h2>
          <p className="ile-center" style={{ maxWidth: 640, margin: '0 auto 36px' }}>
            The questions families ask us most. For everything else, see the <Link href="/parents/faq/">parent FAQ</Link> or reach out above.
          </p>
          <div className="ilp-grid-3">
            {QUICK.map((x) => (
              <div className="ilm-card" key={x.q} style={{ padding: '26px 24px' }}>
                <h3 style={{ fontSize: 18, marginBottom: 10 }}>{x.q}</h3>
                <p style={{ marginBottom: 12 }}>{x.a}</p>
                <Link href={x.href}>{x.link} →</Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
