import type { Metadata } from 'next'
import Link from 'next/link'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'
import AmbassadorGrid from '@/components/AmbassadorGrid'
import { ambassadors } from '@/lib/content/pages'

export const metadata: Metadata = {
  title: 'Alumni',
  description:
    'Once an ILE student, always part of the family. Connect with Alumni Ambassadors, reconnect with friends from your summer, and see how alumni stay involved.',
}

const ARROW = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>

const WAYS = [
  { t: 'Alumni Ambassadors', d: 'Prospective families can connect with our Ambassadors — past students who answer first-hand questions about life on the program.', href: '#ambassadors', cta: 'Meet our ambassadors' },
  { t: 'Reconnect with Friends', d: 'Lost touch with friends from your summer? Over the years, many groups have set up their own Instagram and Facebook pages. If you can’t find yours, reach out and our team will help.', href: '/contact/', cta: 'Get in touch' },
  { t: 'Alumni Stories', d: 'From published authors to those who built a life in Ireland, our alumni carry their experience into everything they do.', href: '#stories', cta: 'Read alumni stories' },
]

// Restored from the old /alumni/ page, in the alumni's own words.
const STORIES = [
  {
    t: 'Durham Family Thoughts',
    lead: 'The Durham family has been a huge supporter of this program for decades — starting with four siblings, and now four from the next generation.',
    more: 'This is not just a tourist trip to Ireland. This is an opportunity of a lifetime. Traveling to Ireland, learning the history and culture, making new friends, learning self-reliance, and gaining independence are just a few of the benefits. Simply put, this program is priceless. Listen to Maureen and give the gift of a lifetime to a special teen in your life!',
  },
  {
    t: 'A New Book from an Alumna Author',
    lead: 'Elevation and Beyond, by Marcy Gannon (Irish Life Experience / Irish Way alumna, 1993), is the true story of the birth of an unreasonable devotion to a rock band.',
    more: 'It is one fan’s voyage through life within the context of that devotion, following an arcing, sometimes looping, path from self-centered isolation to connection and integration. It begins in an Irish Catholic family in the eighties, where the author first hears U2 on her older siblings’ vinyl. After a traumatic brain injury in adolescence, the only light through the depression that followed was Bono singing alone at a darkened bar in the 1992 video for “One.” From there, the chase begins — from a teenage bedroom wallpapered with U2 to seeing them live again, and again, and again. Available on Amazon.',
    href: '/blog/hot-off-the-press-from-alumna-author/', cta: 'Read the announcement',
  },
  {
    t: 'Irish Dance Journals',
    lead: 'Calling all Irish dancers! ILE alumna, counselor, and dancer extraordinaire Casey O’Connor Kelly has published three Irish Dance Journals on Amazon.',
    more: 'They are sprinkled with coloring pages, inspiration, and tips to encourage you along the way to meeting your dance goals. Order them, check them out, and keep practicing those 1, 2, 3’s!',
  },
  {
    t: 'Alumna Starts Life in Ireland',
    lead: '“Ireland has become my home this past year, and what a year it has been. My journey started here at 17 with the ILE program.”',
    more: '“They say all roads lead to Ireland, and for me this rings true. If it was not for the ILE, I would have never met some of my nearest and dearest friends, eventually meeting the love of my life, and recently giving birth to my miracle Irish baby. As a teenager, you never picture what your life will be like 20 years after a summer of a lifetime abroad. I have lived, loved, and breathed the Irish air, and now it is my new home. Thank you so much to the ILE for some of the biggest Irish blessings I could have ever asked for. There is so much to discover in Ireland that you might just discover yourself and your future.” — Katy Farrell O’Connor',
  },
]

export default function AlumniPage() {
  return (
    <main>
      <PageHero
        eyebrow="Alumni"
        title={<>Once ILE, <em>Always ILE</em></>}
        subtitle="Generations of students have crossed the Atlantic with us since 1998 — and the bonds formed over one Irish summer last a lifetime."
        image="/images/ile-kylemore-abbey-group.jpg"
        breadcrumb={[{ label: 'Alumni' }]}
      />

      <section className="ile-section ile-section--cream">
        <div className="ile-container ile-center">
          <span className="ile-eyebrow">Stay Connected</span>
          <h2 className="ile-h2">Part of the Family for Life</h2>
          <div className="ilp-grid-3" style={{ marginTop: 44 }}>
            {WAYS.map((w) => (
              <div className="ilm-card" key={w.t}>
                <h3 style={{ fontSize: 20, marginBottom: 10 }}>{w.t}</h3>
                <p style={{ fontSize: 14.5, color: 'var(--ile-ink-muted)', lineHeight: 1.7 }}>{w.d}</p>
                <Link href={w.href} className="ilm-post-more">{w.cta} {ARROW}</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="stories" className="ile-section ile-section--white">
        <div className="ile-container">
          <div className="ile-center">
            <span className="ile-eyebrow">Alumni Stories</span>
            <h2 className="ile-h2">Where an Irish Summer Leads</h2>
            <p className="ile-lead">Throughout the years, our alumni have played a tremendous part in the success of this program. Here are a few of their stories.</p>
          </div>
          <div className="ilp-grid-2" style={{ marginTop: 44 }}>
            {STORIES.map((st) => (
              <article className="ilm-card ilv-partner" key={st.t}>
                <h3>{st.t}</h3>
                <p>{st.lead}</p>
                <details className="ilt-more">
                  <summary>Read the full story</summary>
                  <p>{st.more}</p>
                </details>
                {st.href && <Link href={st.href} className="ilm-post-more">{st.cta} {ARROW}</Link>}
              </article>
            ))}
          </div>
          <div className="ile-center" style={{ marginTop: 36 }}>
            <Link href="/blog/topic/alumni-stories/" className="ile-btn ile-btn--ghost">More alumni stories on the blog {ARROW}</Link>
          </div>
        </div>
      </section>

      <section id="ambassadors" className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ile-center">
            <span className="ile-eyebrow">Alumni Ambassadors</span>
            <h2 className="ile-h2">Hear It From Our Alumni</h2>
            <p className="ile-lead">Past students share their ILE summers in their own words — and are happy to answer questions from families considering the program.</p>
          </div>
          <AmbassadorGrid items={ambassadors()} />
        </div>
      </section>

      <section className="ile-section ile-section--cream-deep ile-center">
        <div className="ile-container">
          <span className="ile-eyebrow">A Legacy of Summers</span>
          <h2 className="ile-h2">Decades of Memories</h2>
          <p className="ile-lead">From Blarney Castle to the Poulnabrone Dolmen, our alumni galleries span generations of students discovering Ireland together. Multi-generational families now send their own children on the very program they once loved.</p>
          <div style={{ marginTop: 28, display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link href="/gallery/" className="ile-btn ile-btn--primary">View the Gallery {ARROW}</Link>
            <Link href="/blog/topic/summer-diaries/" className="ile-btn ile-btn--ghost">Read the Summer Diaries</Link>
          </div>
        </div>
      </section>

      {/* In Memoriam */}
      <section className="ile-section ile-section--forest ile-center">
        <div className="ile-container">
          <span className="ile-eyebrow">In Memoriam</span>
          <h2 className="ile-h2">Remembering Our Community</h2>
          <p className="ile-lead">We hold a special place for the members of our ILE family who are no longer with us. Their spirit remains part of every summer we share.</p>
          <div style={{ marginTop: 28 }}>
            <Link href="/in-memoriam/" className="ile-btn ile-btn--outline-light">In Memoriam {ARROW}</Link>
          </div>
        </div>
      </section>

      <CtaBand title="Send the Next Generation" text="Were you an ILE student? Help a young person in your life discover the magic of Ireland." />
    </main>
  )
}
