import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import Clover from '@/components/Clover'
import SectionDivider from '@/components/SectionDivider'
import ThankYouGreeting from '@/components/ThankYouGreeting'
import { SITE } from '@/lib/seo/schemas'

// Where the Request Information forms land after a successful submission.
// Not in the sitemap and never indexed: it only makes sense after a form.
export const metadata: Metadata = {
  title: 'Thank You',
  description: 'Thanks for requesting information about the Irish Life Experience — here is what happens next.',
  alternates: { canonical: '/thank-you/' },
  robots: { index: false, follow: false },
}

const I = {
  arrow: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>,
  check: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>,
  inbox: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>,
  guide: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" /><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" /></svg>,
  chat: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>,
  calendar: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>,
  phone: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" /></svg>,
  mail: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></svg>,
}

const STEPS = [
  { ico: I.inbox, t: 'We’ve Got Your Request', d: 'Your details are safely with our team — no need to send anything else.' },
  { ico: I.chat, t: 'A Real Person Reaches Out', d: 'Within 1–2 business days we’ll call or email to answer your questions.' },
  { ico: I.guide, t: 'Get the Full Picture', d: 'Program dates, pricing, the itinerary, and what’s included — all of it.' },
]

const EXPLORE = [
  { kicker: 'The Program', t: '25 Days Across Ireland', d: 'Waterford, Dublin, Killarney & Galway — see the whole journey.', href: '/programs/', img: '/images/photo-8282.jpg' },
  { kicker: 'Parents', t: 'Answers for Families', d: 'Safety, supervision, accommodations and travel, explained.', href: '/parents/faq/', img: '/images/photo-3301.jpg' },
  { kicker: 'Testimonials', t: 'Hear It From Our Alumni', d: 'Students and parents on the summer that changed everything.', href: '/testimonials/', img: '/images/photo-1979.jpg' },
]

export default function ThankYouPage() {
  return (
    <main>
      {/* ── HERO ── */}
      <section className="ilp-hero ilp-hero--photo ilp-hero--text-left ilp-hero--split ilt-hero">
        <Image className="ilp-hero-img" src="/images/ile-giants-causeway-group.jpg" alt="" aria-hidden="true" fill priority sizes="100vw" style={{ objectFit: 'cover' }} />
        <div className="ilp-hero-inner">
          <span className="ilt-badge" aria-hidden="true">{I.check}</span>
          <span className="ile-script ilt-script">Go raibh maith agat!</span>
          <ThankYouGreeting />
          <p className="ilp-hero-sub">
            Your request is on its way to our team. Keep an eye on your inbox and phone — we&apos;ll be in touch
            within 1–2 business days with everything you need to know about the Irish summer of a lifetime.
          </p>
        </div>
      </section>

      {/* ── WHAT HAPPENS NEXT ── */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <SectionDivider />
          <span className="ile-eyebrow">What Happens Next</span>
          <h2 className="ile-h2">Three Easy Steps to Ireland</h2>
          <ol className="ilt-steps">
            {STEPS.map((s, i) => (
              <li className="ilt-step" key={s.t}>
                <span className="ilt-step-num">{i + 1}</span>
                <span className="ilt-step-ico">{s.ico}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── TALK TO TARYN ── */}
      <section className="ile-section ile-section--forest">
        <div className="ile-container">
          <div className="ilt-talk">
            <div className="ilt-talk-photo">
              <Image src="/images/team-taryn-harrison.png" alt="Taryn Harrison" width={220} height={220} />
              <span className="ilt-talk-clover"><Clover size={22} /></span>
            </div>
            <div className="ilt-talk-body">
              <span className="ile-script">Can&apos;t Wait?</span>
              <h2>Talk With Taryn, Our Founder</h2>
              <p>
                Taryn has been taking high school students to Ireland for over 25 years. Whether you&apos;re wondering
                about dates, safety, or whether ILE is the right fit for your student, she&apos;s happy to help.
              </p>
              <div className="ilt-talk-actions">
                {SITE.consultationUrl && (
                  <a href={SITE.consultationUrl} target="_blank" rel="noopener noreferrer" className="ile-btn ile-btn--gold">
                    {I.calendar} Book a Free Consultation
                  </a>
                )}
                <a href={`tel:${SITE.phone}`} className={`ile-btn ${SITE.consultationUrl ? 'ile-btn--outline-light' : 'ile-btn--gold'}`}>
                  {I.phone} Call {SITE.phoneDisplay}
                </a>
                <a href={`mailto:${SITE.email}`} className="ile-btn ile-btn--outline-light">{I.mail} Email Us</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── KEEP EXPLORING ── */}
      <section className="ile-section ile-section--cream-deep">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">While You Wait</span>
          <h2 className="ile-h2">Start Dreaming of Ireland</h2>
          <p className="ile-lead">Get a head start on the questions every family asks — and a taste of the summer ahead.</p>
          <div className="ilm-tracks-grid ilt-explore-grid">
            {EXPLORE.map((t) => (
              <Link href={t.href} className="ilm-track ilm-track--photo" key={t.kicker}>
                <div className="ilm-track-photo"><Image src={t.img} alt={t.kicker} width={640} height={400} sizes="(max-width: 900px) 100vw, 33vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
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

      {/* ── READY TO APPLY ── */}
      <section className="ile-section ile-section--white ile-section--tight">
        <div className="ile-container">
          <div className="ilt-ready">
            <div>
              <span className="ile-eyebrow">Ready When You Are</span>
              <h2 className="ile-h2">Already Know ILE Is the One?</h2>
              <p>Apply online and hold your student&apos;s place with a $600 deposit — decisions arrive within about two weeks.</p>
            </div>
            <div className="ilt-ready-actions">
              <Link href="/apply/#application" className="ile-btn ile-btn--gold">Apply Now {I.arrow}</Link>
              <a href={SITE.social.instagram} target="_blank" rel="noopener noreferrer" className="ile-btn ile-btn--ghost">Follow on Instagram</a>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}
