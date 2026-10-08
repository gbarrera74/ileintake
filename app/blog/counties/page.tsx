import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import PageHero from '@/components/PageHero'
import CtaBand from '@/components/CtaBand'
import BlogToolbar from '@/components/blog/BlogToolbar'
import JsonLd from '@/lib/seo/JsonLd'
import { breadcrumb } from '@/lib/seo/schemas'
import { COUNTIES, PROVINCES } from '@/lib/blog/taxonomy'
import { countyDestinations } from '@/lib/blog/archives'
import { postsInCounty } from '@/lib/blog/posts'

export const metadata: Metadata = {
  title: 'Stories by County | Blog',
  description: 'Browse nearly two decades of Irish Life Experience stories by county and destination — from Waterford and Dublin to Kerry, Galway, Clare, and the Causeway Coast.',
  alternates: { canonical: '/blog/counties/' },
}

export default function CountiesPage() {
  const counties = COUNTIES
    .map((c) => {
      const posts = postsInCounty(c.slug)
      return { ...c, n: posts.length, cover: c.image ?? posts[0]?.cover, places: countyDestinations(c.slug) }
    })
    .filter((c) => c.n > 0)

  return (
    <main>
      <JsonLd data={breadcrumb([{ name: 'Blog', path: '/blog/' }, { name: 'Counties', path: '/blog/counties/' }])} />
      <PageHero
        eyebrow="Blog · Explore Ireland"
        title={<>Stories by <em>County</em></>}
        subtitle={`Every ILE summer crosses the island. Pick a county — or a single destination within it — to read every story from there.`}
        image="/images/hero-cliffs.webp"
        breadcrumb={[{ label: 'Blog', href: '/blog/' }, { label: 'Counties' }]}
      />
      <section className="ile-section ile-section--cream">
        <div className="ile-container">
          <BlogToolbar />
          {PROVINCES.map((prov) => {
            const list = counties.filter((c) => c.province === prov)
            if (!list.length) return null
            return (
              <section key={prov} className="ilb-province" aria-labelledby={`prov-${prov}`}>
                <h2 id={`prov-${prov}`} className="ilb-province-h"><span>{prov}</span></h2>
                <div className="ilb-county-grid">
                  {list.map((c) => (
                    <article key={c.slug} className="ilb-county">
                      <Link href={`/blog/county/${c.slug}/`} className="ilb-county-head">
                        {c.cover && (
                          <div className="ilb-county-img">
                            <Image src={c.cover} alt="" fill sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw" style={{ objectFit: 'cover' }} />
                          </div>
                        )}
                        <div className="ilb-county-title">
                          <h3>{c.label}</h3>
                          <span>{c.n} {c.n === 1 ? 'story' : 'stories'}</span>
                        </div>
                      </Link>
                      <p>{c.description}</p>
                      {c.places.length > 0 && (
                        <ul className="ilb-county-places" aria-label={`Destinations in ${c.label}`}>
                          {c.places.map((d) => (
                            <li key={d.href}><Link href={d.href}>{d.label}<span>{d.count}</span></Link></li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      </section>
      <CtaBand title="Want to See It for Yourself?" />
    </main>
  )
}
