import Link from 'next/link'
import { TOPICS } from '@/lib/blog/taxonomy'

const SEARCH = <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>

/** Search box + topic chips. The form is a plain GET, so it works without JS. */
export default function BlogToolbar({ active, query = '' }: { active?: string; query?: string }) {
  return (
    <div className="ilb-toolbar">
      <form action="/blog/search/" method="get" role="search" className="ilb-search">
        {SEARCH}
        <label htmlFor="ilb-q" className="ilb-sr">Search the blog</label>
        <input id="ilb-q" type="search" name="q" defaultValue={query} placeholder="Search stories, places, years…" autoComplete="off" />
        <button type="submit" className="ile-btn ile-btn--primary">Search</button>
      </form>
      <nav className="ilb-chips" aria-label="Blog topics">
        <Link href="/blog/" className={`ilb-chip${!active ? ' is-active' : ''}`}>All stories</Link>
        {TOPICS.map((t) => (
          <Link key={t.slug} href={`/blog/topic/${t.slug}/`} className={`ilb-chip${active === t.slug ? ' is-active' : ''}`}>{t.label}</Link>
        ))}
      </nav>
    </div>
  )
}
