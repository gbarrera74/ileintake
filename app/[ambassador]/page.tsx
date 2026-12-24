import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import PageHero from '@/components/PageHero'
import PostBody from '@/components/blog/PostBody'
import AmbassadorGrid from '@/components/AmbassadorGrid'
import JsonLd from '@/lib/seo/JsonLd'
import { breadcrumb } from '@/lib/seo/schemas'
import { ambassadors, getLegacyPage } from '@/lib/content/pages'

// Alumni ambassador profiles keep their old root-level WordPress URLs,
// e.g. /eva-l-ile-2022/. Only those slugs are generated; anything else 404s.
export const dynamicParams = false

export function generateStaticParams() {
  return ambassadors().map((a) => ({ ambassador: a.slug }))
}

type Props = { params: Promise<{ ambassador: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = getLegacyPage((await params).ambassador)
  if (!a) return { title: 'Not Found' }
  return {
    title: `${a.name} — ILE ${a.year} Alumni Ambassador`,
    description: a.excerpt,
    alternates: { canonical: `/${a.slug}/` },
    openGraph: a.photo ? { images: [{ url: a.photo }] } : undefined,
  }
}

export default async function AmbassadorPage({ params }: Props) {
  const a = getLegacyPage((await params).ambassador)
  if (!a || a.kind !== 'ambassador') notFound()
  // The next four ambassadors in list order (wrapping), so every profile is
  // linked from four others — a fixed slice(0, 4) linked the same four everywhere.
  const all = ambassadors()
  const at = all.findIndex((x) => x.slug === a.slug)
  const others = Array.from({ length: Math.min(4, all.length - 1) }, (_, i) => all[(at + 1 + i) % all.length])

  return (
    <main>
      <JsonLd data={breadcrumb([{ name: 'Alumni', path: '/alumni/' }, { name: a.name ?? a.title, path: `/${a.slug}/` }])} />
      <PageHero
        eyebrow={`Alumni Ambassador · ILE ${a.year}`}
        title={<>Meet <em>{a.name}</em></>}
        subtitle="One of our alumni ambassadors — past students who share what an ILE summer is really like."
        breadcrumb={[{ label: 'Alumni', href: '/alumni/' }, { label: a.name ?? a.title }]}
      />

      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <div className="ilb-ambassador">
            {a.photo && (
              <div className="ilb-ambassador-photo">
                <Image src={a.photo} alt={`${a.name} in Ireland, ILE ${a.year}`} width={700} height={860} priority sizes="(max-width: 860px) 100vw, 420px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            )}
            <article className="ilp-prose ilb-article">
              <PostBody blocks={a.blocks} />
              <div className="ilb-ambassador-cta">
                <h3>Questions for an ambassador?</h3>
                <p>We’re happy to connect your family with an ILE alumnus who can share their experience first-hand.</p>
                <Link href="/contact/" className="ile-btn ile-btn--primary">Ask to Talk With an Ambassador</Link>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="ile-section ile-section--white">
        <div className="ile-container">
          <h2 className="ile-h2 ile-center">More Alumni Ambassadors</h2>
          <AmbassadorGrid items={others} />
          <div className="ile-center" style={{ marginTop: 36 }}>
            <Link href="/alumni/#ambassadors" className="ile-btn ile-btn--ghost">Meet All Our Ambassadors</Link>
          </div>
        </div>
      </section>

    </main>
  )
}
