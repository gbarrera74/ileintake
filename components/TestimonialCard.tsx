'use client'

import { useState } from 'react'
import Image from 'next/image'
import type { Testimonial } from '@/lib/content/testimonials'

// Quotes are real customer reviews and are rendered verbatim. Long ones are
// visually clamped and expandable rather than truncated, so nothing is reworded
// or cut from the actual text.
const CLAMP_AT = 320

export default function TestimonialCard({ t }: { t: Testimonial }) {
  const [open, setOpen] = useState(false)
  const isLong = t.q.length > CLAMP_AT

  return (
    <figure className="ilm-tst">
      <div className="ilm-tst-quote">&ldquo;</div>
      <div className="ilm-tst-stars" aria-label="5 out of 5 stars">★★★★★</div>
      <blockquote className={`ilm-tst-body${isLong && !open ? ' is-clamped' : ''}`}>
        <p>{t.q}</p>
      </blockquote>
      {isLong && (
        <button type="button" className="ilm-tst-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? 'Show less' : 'Read full story'}
        </button>
      )}
      <figcaption className="ilm-tst-by">
        {t.img
          ? <Image src={t.img} alt={t.name} width={96} height={96} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <div className="ilm-tst-avatar">{t.name.charAt(0)}</div>}
        <div>
          <div className="ilm-tst-name">{t.name}</div>
          <div className="ilm-tst-role">{[t.role, t.place, t.year].filter(Boolean).join(' · ')}</div>
        </div>
      </figcaption>
    </figure>
  )
}
