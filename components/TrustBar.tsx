// Reassurance for parents right where they decide to apply. Every point is a
// fact stated elsewhere on the site (Parents page, Program page, FAQ).

const CHECK = <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>

export const TRUST_POINTS = [
  'Trusted by families since 1998',
  '7:1 student-to-Staff ratio',
  'Staff trained in CPR and First Aid',
  'All-inclusive, airfare to activities',
]

export default function TrustBar({ tone = 'light', quote = false }: { tone?: 'light' | 'dark'; quote?: boolean }) {
  return (
    <div className={`iltr iltr--${tone}`}>
      <ul className="iltr-points">
        {TRUST_POINTS.map((p) => <li key={p}><span className="iltr-check">{CHECK}</span>{p}</li>)}
      </ul>
      {quote && (
        <figure className="iltr-quote">
          <blockquote>“I dropped off a shy, nervous girl that first day and she came home a stronger, more self-assured young woman.”</blockquote>
          <figcaption>Peggy L., mother of Elizabeth (ILE 2019)</figcaption>
        </figure>
      )}
    </div>
  )
}
