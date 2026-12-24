import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import SectionDivider from '@/components/SectionDivider'
import ThankYouGreeting from '@/components/ThankYouGreeting'
import { I, TalkWithTaryn } from '@/components/ThankYouShared'
import { SITE } from '@/lib/seo/schemas'

// Where the Request Information forms land after a successful submission.
// Not in the sitemap and never indexed: it only makes sense after a form.
export const metadata: Metadata = {
  title: 'Thank You',
  description: 'Thanks for requesting information about the Irish Life Experience — here is what happens next.',
  alternates: { canonical: '/thank-you/' },
  robots: { index: false, follow: false },
}

const STEPS = [
  { ico: I.inbox, t: 'We’ve Got Your Request', d: 'Your details are safely with our Team — no need to send anything else.' },
  { ico: I.chat, t: 'A Real Person Reaches Out', d: 'Within 1–2 business days we’ll call or email to answer your questions.' },
  { ico: I.guide, t: 'Get the Full Picture', d: 'Program dates, pricing, the itinerary, and what’s included — all of it.' },
]

const EXPLORE = [
  { kicker: 'The Program', t: '25 Days Across Ireland', d: 'Waterford, Dublin, Killarney and Galway — see the whole journey.', href: '/programs/', img: '/images/photo-8282.jpg' },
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
            Your request is on its way to our Team. Keep an eye on your inbox and phone — we&apos;ll be in touch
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
      <TalkWithTaryn>
        Taryn has been taking high school students to Ireland for over 25 years. Whether you&apos;re wondering
        about dates, safety, or whether ILE is the right fit for your student, she&apos;s happy to help.
      </TalkWithTaryn>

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
