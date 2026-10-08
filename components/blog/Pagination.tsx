import Link from 'next/link'

/** Page 1 lives at `base`, the rest at `${base}page/N/` — the WordPress scheme. */
export const pageHref = (base: string, n: number) => (n <= 1 ? base : `${base}page/${n}/`)

export default function Pagination({ base, page, pages }: { base: string; page: number; pages: number }) {
  if (pages <= 1) return null
  // First, last, and a window around the current page.
  const nums = [...new Set([1, page - 2, page - 1, page, page + 1, page + 2, pages])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b)
  return (
    <nav className="ilb-pager" aria-label="Blog pages">
      {page > 1 ? <Link href={pageHref(base, page - 1)} rel="prev" className="ilb-pager-step">← Newer</Link> : <span className="ilb-pager-step is-off">← Newer</span>}
      <ol>
        {nums.map((n, i) => (
          <li key={n}>
            {i > 0 && n - nums[i - 1] > 1 && <span className="ilb-pager-gap">…</span>}
            {n === page
              ? <span className="ilb-pager-num is-current" aria-current="page">{n}</span>
              : <Link href={pageHref(base, n)} className="ilb-pager-num">{n}</Link>}
          </li>
        ))}
      </ol>
      {page < pages ? <Link href={pageHref(base, page + 1)} rel="next" className="ilb-pager-step">Older →</Link> : <span className="ilb-pager-step is-off">Older →</span>}
    </nav>
  )
}
