import Link from 'next/link'
import { TOPICS, COUNTIES } from '@/lib/blog/taxonomy'
import { archiveKeys } from '@/lib/blog/archives'

const SEARCH = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>

/** Search box, topic chips, and county chips. The form is a plain GET, so it works without JS. */
export default function BlogToolbar({ active, activeCounty, query = '' }: { active?: string; activeCounty?: string; query?: string }) {
  const counties = archiveKeys('county')
  return (
    <div className="ilb-toolbar">
      <form action="/blog/search/" method="get" role="search" className="ilb-search">
        {SEARCH}
        <label htmlFor="ilb-q" className="ilb-sr">Search the blog</label>
        <input id="ilb-q" type="search" name="q" defaultValue={query} placeholder="Search stories, counties, places, years…" autoComplete="off" />
        <button type="submit" className="ile-btn ile-btn--primary">Search</button>
      </form>
      <nav className="ilb-chips" aria-label="Blog topics">
        <Link href="/blog/" className={`ilb-chip${!active && !activeCounty ? ' is-active' : ''}`}>All stories</Link>
        {TOPICS.map((t) => (
          <Link key={t.slug} href={`/blog/topic/${t.slug}/`} className={`ilb-chip${active === t.slug ? ' is-active' : ''}`}>{t.label}</Link>
        ))}
      </nav>
      <nav className="ilb-chips ilb-chips--counties" aria-label="Blog counties">
        <Link href="/blog/counties/" className="ilb-chips-label">By county</Link>
        {COUNTIES.filter((c) => counties.includes(c.slug)).map((c) => (
          <Link key={c.slug} href={`/blog/county/${c.slug}/`} className={`ilb-chip ilb-chip--place${activeCounty === c.slug ? ' is-active' : ''}`} aria-current={activeCounty === c.slug ? 'page' : undefined}>{c.short}</Link>
        ))}
      </nav>
    </div>
  )
}
