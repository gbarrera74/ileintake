'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'

type Entry = { s: string; t: string; d: string; i: string; e: string; c: string; g: string[]; b: string }

// Accent- and case-insensitive: "Inis Mór" matches "inis mor".
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function score(e: Entry, terms: string[]): number {
  const title = fold(e.t), tags = fold(e.g.join(' ')), ex = fold(e.e), body = fold(e.b)
  let total = 0
  for (const term of terms) {
    const s = (title.includes(term) ? 6 : 0) + (tags.includes(term) ? 4 : 0) + (ex.includes(term) ? 2 : 0) + (body.includes(term) ? 1 : 0)
    if (!s) return 0 // every word must match somewhere
    total += s
  }
  return total
}

const SUGGESTIONS = ['County Kerry', 'Galway', 'Blarney', 'Croke Park', 'Cliffs of Moher', 'Giant’s Causeway', 'Christmas', '2019']

export default function SearchResults() {
  const [q, setQ] = useState(useSearchParams().get('q') ?? '')
  const [index, setIndex] = useState<Entry[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    fetch('/blog/search-index.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setIndex)
      .catch(() => setFailed(true))
  }, [])

  // Keep the URL shareable as the visitor types.
  useEffect(() => {
    const url = q ? `/blog/search/?q=${encodeURIComponent(q)}` : '/blog/search/'
    window.history.replaceState(null, '', url)
  }, [q])

  const results = useMemo(() => {
    const terms = fold(q).split(/\s+/).filter((t) => t.length > 1)
    if (!index || !terms.length) return []
    return index
      .map((e) => ({ e, s: score(e, terms) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || (a.e.i < b.e.i ? 1 : -1))
      .map((x) => x.e)
  }, [q, index])

  return (
    <div className="ilb-searchpage">
      <form className="ilb-search ilb-search--big" role="search" onSubmit={(e) => e.preventDefault()}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>
        <label htmlFor="ilb-q-live" className="ilb-sr">Search the blog</label>
        <input id="ilb-q-live" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search stories, places, people, years…" autoFocus autoComplete="off" />
      </form>

      {!q.trim() && (
        <div className="ilb-suggest">
          <span>Try:</span>
          {SUGGESTIONS.map((s) => <button key={s} type="button" className="ilb-chip" onClick={() => setQ(s)}>{s}</button>)}
        </div>
      )}

      <p className="ilb-count" aria-live="polite">
        {failed ? 'Search is unavailable right now — browse by topic below.'
          : !index ? 'Loading the archive…'
          : q.trim() ? `${results.length} ${results.length === 1 ? 'story matches' : 'stories match'} “${q.trim()}”` : ''}
      </p>

      {results.length > 0 && (
        <ul className="ilb-results">
          {results.slice(0, 60).map((r) => (
            <li key={r.s}>
              <Link href={`/blog/${r.s}/`} className="ilb-result">
                <div className="ilb-result-img"><Image src={r.c} alt="" width={240} height={160} sizes="160px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
                <div>
                  <div className="ilm-post-date"><time dateTime={r.i}>{r.d}</time></div>
                  <h3>{r.t}</h3>
                  <p>{r.e}</p>
                  <div className="ilb-result-tags">{r.g.slice(0, 4).map((g) => <span key={g}>{g}</span>)}</div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {index && q.trim() && !results.length && (
        <p className="ilb-empty">No stories match that search. Try a county like “Kerry”, a place like “Dingle”, a year like “2015”, or browse by county below.</p>
      )}
    </div>
  )
}
