import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import SectionDivider from '@/components/SectionDivider'
import ThankYouGreeting from '@/components/ThankYouGreeting'
import { I, TalkWithTaryn } from '@/components/ThankYouShared'

// Where the application form lands after a successful submission.
// Not in the sitemap and never indexed: it only makes sense after applying.
export const metadata: Metadata = {
  title: 'Application Received',
  description: 'Your Irish Life Experience application is in — here is what happens next.',
  alternates: { canonical: '/apply/thank-you/' },
  robots: { index: false, follow: false },
}

const STEPS = [
  { ico: I.inbox, t: 'We Review Your Application', d: 'Our Team reads every application personally and will reach out within a few days.' },
  { ico: I.doc, t: 'Recommendations and Transcript', d: 'We contact your teacher and counselor for their recommendations. You send a current school transcript.' },
  { ico: I.card, t: 'Reserve Your Spot', d: 'A $600 deposit holds your place ($100 is non-refundable if not accepted). We’ll send the details.' },
  { ico: I.plane, t: 'Hear Back Within 14 Days', d: 'Once your file is complete, you’ll have our decision in about two weeks.' },
]

const TODO = [
  { t: 'Give your teacher and counselor a heads-up', d: 'Let them know a request from ILE is on its way so it doesn’t sit in their inbox.' },
  { t: 'Request a current transcript', d: 'Your school counseling office can usually send one within a week.' },
  { t: 'Have the $600 deposit ready', d: 'Paying before January 1 locks in the early-bird rate of $6,050.' },
  { t: 'Check your passport', d: 'No passport yet, or it expires soon? Start now — processing can take several weeks.' },
]

const EXPLORE = [
  { kicker: 'The Program', t: '25 Days Across Ireland', d: 'Waterford, Dublin, Killarney and Galway — see the whole journey.', href: '/programs/', img: '/images/photo-8282.jpg' },
  { kicker: 'Parents', t: 'Answers for Families', d: 'Safety, supervision, accommodations and travel, explained.', href: '/parents/faq/', img: '/images/photo-3301.jpg' },
  { kicker: 'Testimonials', t: 'Hear It From Our Alumni', d: 'Students and parents on the summer that changed everything.', href: '/testimonials/', img: '/images/photo-1979.jpg' },
]

export default function ApplicationThankYouPage() {
  return (
    <main>
      {/* ── HERO ── */}
      <section className="ilp-hero ilp-hero--photo ilp-hero--text-left ilp-hero--split ilt-hero">
        <Image className="ilp-hero-img" src="/images/ile-giants-causeway-group.jpg" alt="" aria-hidden="true" fill priority sizes="100vw" style={{ objectFit: 'cover' }} />
        <div className="ilp-hero-inner">
          <span className="ilt-badge" aria-hidden="true">{I.check}</span>
          <span className="ile-script ilt-script">Go raibh maith agat!</span>
          <ThankYouGreeting variant="application" />
          <p className="ilp-hero-sub">
            Your application is safely with the ILE Team. That was the biggest step — the rest is quick,
            and we&apos;ll guide you through each part of it.
          </p>
        </div>
      </section>

      {/* ── WHAT HAPPENS NEXT ── */}
      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <SectionDivider />
          <span className="ile-eyebrow">What Happens Next</span>
          <h2 className="ile-h2">From Application to Ireland</h2>
          <ol className="ilt-steps ilt-steps--4">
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

      {/* ── TO-DO ── */}
      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ilt-todo">
            <div className="ilt-todo-intro">
              <span className="ile-eyebrow">Get a Head Start</span>
              <h2 className="ile-h2">Your Short To-Do List</h2>
              <p>Nothing here is due today. Taking care of these early just means a faster decision.</p>
            </div>
            <ul className="ilt-todo-list">
              {TODO.map((t) => (
                <li key={t.t}>
                  <span className="ilt-todo-chk" aria-hidden="true">{I.check}</span>
                  <div>
                    <strong>{t.t}</strong>
                    <span>{t.d}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ── TALK TO TARYN ── */}
      <TalkWithTaryn script="Questions?" title="Taryn Is Here to Help">
        Taryn has been taking high school students to Ireland for over 25 years. If you have a question about
        your application, the deposit, or anything else, just reach out.
      </TalkWithTaryn>

      {/* ── KEEP EXPLORING ── */}
      <section className="ile-section ile-section--cream-deep">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">While You Wait</span>
          <h2 className="ile-h2">Start Dreaming of Ireland</h2>
          <p className="ile-lead">A taste of the summer ahead, and answers to the questions every family asks.</p>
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
    </main>
  )
}
