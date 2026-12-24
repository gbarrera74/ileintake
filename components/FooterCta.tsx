'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { PROGRAM } from '@/lib/program'

// The marketing "Apply Now" banner at the top of the footer. It's hidden on the
// login and family dashboard pages, where a signing-in or signed-in family
// doesn't need a marketing call to apply. Staff pages keep it.
const HIDE_ON = /^\/(login|portal)(\/|$)/

export default function FooterCta() {
  const pathname = usePathname()
  if (HIDE_ON.test(pathname || '')) return null
  return (
    <div className="ilef-cta-band">
      <span className="ile-script">Céad Míle Fáilte</span>
      <h2>The Adventure of a Lifetime Awaits</h2>
      <p>A hundred thousand welcomes to Ireland. Join us next summer for 25 unforgettable days of culture, friendship, and discovery.</p>
      <div className="ilef-cta-dates">
        <span className="ilef-dates-label">Trip Dates</span><strong className="ilef-dates-value">{PROGRAM.label}</strong>
      </div>
      <div className="ilef-cta-actions">
        <Link href="/apply/#application" className="ile-btn ile-btn--gold">Apply Now</Link>
        <Link href="/contact/" className="ile-btn ile-btn--outline-light">Speak With Our Team</Link>
      </div>
    </div>
  )
}
