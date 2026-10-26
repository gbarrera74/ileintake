import type { Metadata } from 'next'
import Image from 'next/image'
import PageHero from '@/components/PageHero'
import ContactForm from '@/components/ContactForm'
import { SITE } from '@/lib/seo/schemas'

export const metadata: Metadata = {
  alternates: { canonical: '/contact/' },
  title: 'Contact Us',
  description:
    'Get in touch with the Irish Life Experience. Book a call with founder Taryn Harrison, call 855-IRISH-LIFE, email info@irishlifeexperience.com, or send us a message — a real person will reply.',
}

function Pin() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z" /><circle cx="12" cy="10" r="3" /></svg> }
function Phone() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" /></svg> }
function Mail() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg> }

export default function ContactPage() {
  return (
    <main>
      <PageHero
        eyebrow="Contact"
        title={<>Get in <em>Touch</em></>}
        subtitle="Have a question about the program, pricing, or what your student's summer will look like? Book a call with Taryn or send us a message."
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
                    <h2>Book a call with Taryn</h2>
                    <p>Taryn Harrison has taken high school students to Ireland for over 25 years. Pick a time for a free 30-minute video call and ask her anything: safety, the itinerary, cost, or whether ILE is right for your student.</p>
                  </div>
                </div>
                <iframe
                  className="ilc-book-cal"
                  src={`${SITE.consultationUrl}?gv=true`}
                  title="Book a call with Taryn Harrison"
                  loading="lazy"
                />
                <p className="ilc-book-note">
                  Calendar not loading? <a href={SITE.consultationUrl} target="_blank" rel="noopener noreferrer">Open Taryn&apos;s booking page</a>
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
              <span><span className="lbl">Email Us</span><span className="val">{SITE.email}</span></span>
            </a>
            <div className="ilc-reach-item">
              <span className="ic"><Pin /></span>
              <span><span className="lbl">Visit Us</span><span className="val">{SITE.address.street}, {SITE.address.city}, {SITE.address.region} {SITE.address.postalCode}</span></span>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
