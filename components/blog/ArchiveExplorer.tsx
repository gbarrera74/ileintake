import Link from 'next/link'
import { COUNTIES, TOPICS } from '@/lib/blog/taxonomy'
import { postsInCounty, postsInTopic, postsInYear, years } from '@/lib/blog/posts'

/** "Explore the archive" — every topic, county, and year with post counts. */
export default function ArchiveExplorer() {
  const counties = COUNTIES.map((c) => ({ ...c, n: postsInCounty(c.slug).length })).filter((c) => c.n > 0)
  return (
    <section className="ile-section ile-section--white ilb-explore" aria-labelledby="ilb-explore-h">
      <div className="ile-container">
        <div className="ile-center">
          <span className="ile-eyebrow">The Archive</span>
          <h2 id="ilb-explore-h" className="ile-h2">Explore Every Story</h2>
          <p className="ile-lead">Nearly two decades of ILE summers — browse by topic, by county, or by year.</p>
        </div>
        <div className="ilb-explore-grid">
          <div>
            <h3>By Topic</h3>
            <ul className="ilb-explore-list">
              {TOPICS.map((t) => (
                <li key={t.slug}><Link href={`/blog/topic/${t.slug}/`}>{t.label}<span>{postsInTopic(t.slug).length}</span></Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h3>By County</h3>
            <ul className="ilb-explore-list">
              {counties.map((c) => (
                <li key={c.slug}><Link href={`/blog/county/${c.slug}/`}>{c.label}<span>{c.n}</span></Link></li>
              ))}
            </ul>
            <Link href="/blog/counties/" className="ilb-explore-more">Every county &amp; destination →</Link>
          </div>
          <div>
            <h3>By Year</h3>
            <ul className="ilb-explore-years">
              {years().map((y) => (
                <li key={y}><Link href={`/blog/year/${y}/`}>{y}<span>{postsInYear(y).length}</span></Link></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
