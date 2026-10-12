'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'

export type ExplorerTour = { name: string; short: string; long: string; stories?: { href: string; label: string } }
export type ExplorerCounty = { slug: string; short: string; label: string; province: string; description: string; image?: string; tours: ExplorerTour[] }

/** County picker for the Tours page: one county at a time, with a photo banner and its tours beside it. */
export default function ToursExplorer({ counties }: { counties: ExplorerCounty[] }) {
  const [active, setActive] = useState(counties[0]?.slug)

  // Open the county named in the URL hash (e.g. /students/tours/#clare).
  useEffect(() => {
    const pick = () => {
      const slug = window.location.hash.slice(1)
      if (counties.some((c) => c.slug === slug)) setActive(slug)
    }
    pick()
    window.addEventListener('hashchange', pick)
    return () => window.removeEventListener('hashchange', pick)
  }, [counties])

  const county = counties.find((c) => c.slug === active) ?? counties[0]
  if (!county) return null

  return (
    <div className="ilx">
      <div className="ilb-chips ilx-tabs" role="tablist" aria-label="Choose a county">
        {counties.map((c) => (
          <button
            key={c.slug}
            type="button"
            role="tab"
            id={`ilx-tab-${c.slug}`}
            aria-selected={c.slug === county.slug}
            aria-controls="ilx-panel"
            className={`ilb-chip ilb-chip--place${c.slug === county.slug ? ' is-active' : ''}`}
            onClick={() => setActive(c.slug)}
          >
            {c.short}<span className="ilb-chip-n">{c.tours.length}</span>
          </button>
        ))}
      </div>

      <div className="ilx-panel" id="ilx-panel" role="tabpanel" aria-labelledby={`ilx-tab-${county.slug}`} key={county.slug}>
        <div className={`ilx-banner${county.image ? '' : ' ilx-banner--plain'}`}>
          {county.image && (
            <Image src={county.image} alt="" fill sizes="(max-width: 900px) 100vw, 40vw" style={{ objectFit: 'cover' }} />
          )}
          <div className="ilx-banner-body">
            <span className="ilx-banner-kicker">{county.province}</span>
            <h3>{county.label}</h3>
            <p>{county.description}</p>
            <span className="ilx-banner-count">{county.tours.length} {county.tours.length === 1 ? 'tour' : 'tours'}</span>
          </div>
        </div>

        <ul className="ilx-list">
          {county.tours.map((t) => (
            <li key={t.name} className="ilx-item">
              <details>
                <summary>
                  <span className="ilx-item-name">{t.name}</span>
                  <span className="ilx-item-short">{t.short}</span>
                </summary>
                <p>{t.long}</p>
                {t.stories && <Link href={t.stories.href} className="ilt-stories">{t.stories.label} →</Link>}
              </details>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
