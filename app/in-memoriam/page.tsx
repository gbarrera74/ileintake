import type { Metadata } from 'next'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'
import PostBody from '@/components/blog/PostBody'
import { getLegacyPage } from '@/lib/content/pages'

export const metadata: Metadata = {
  title: 'In Memoriam',
  description: 'Remembering the members of the Irish Life Experience family who are no longer with us.',
  alternates: { canonical: '/in-memoriam/' },
}

export default function InMemoriamPage() {
  const page = getLegacyPage('in-memoriam')!
  return (
    <main>
      <PageHero
        eyebrow="In Memoriam"
        title={<>Remembering Our <em>Community</em></>}
        subtitle="We hold a special place for the members of our ILE family who are no longer with us. Their spirit remains part of every summer we share."
        breadcrumb={[{ label: 'Alumni', href: '/alumni/' }, { label: 'In Memoriam' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <article className="ilp-prose ilp-prose--center ilb-article ilb-memoriam">
            <PostBody blocks={page.blocks} />
          </article>
        </div>
      </section>
      <CtaBand
        eyebrow="Always Part of the Family"
        title="Share a Memory"
        text="If you would like to share a memory or tribute with the ILE family, we would love to hear from you."
        primary={{ label: 'Get in Touch', href: '/contact/' }}
        secondary={{ label: 'Alumni', href: '/alumni/' }}
      />
    </main>
  )
}
