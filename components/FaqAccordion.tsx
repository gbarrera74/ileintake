'use client'

import { useId, useState } from 'react'

export type Faq = { q: string; a: string }

function Plus() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

export default function FaqAccordion({ items }: { items: Faq[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const baseId = useId()
  return (
    <div className="ilp-faq">
      {items.map((item, i) => {
        const btnId = `${baseId}-btn-${i}`
        const panelId = `${baseId}-panel-${i}`
        const isOpen = open === i
        return (
          <div key={item.q} className={`ilp-faq-item${isOpen ? ' is-open' : ''}`}>
            <button
              id={btnId}
              type="button"
              className="ilp-faq-q"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpen(isOpen ? null : i)}
            >
              {item.q}
              <Plus />
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={btnId}
              aria-hidden={!isOpen}
              className="ilp-faq-a"
            >
              <div className="ilp-faq-a-inner">{item.a}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
