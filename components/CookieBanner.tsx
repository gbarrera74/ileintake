'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

const KEY = 'ile-consent-v1'
type Consent = 'granted' | 'denied'

// Broadcast the current consent so TrackingScripts can gate on it (no context needed).
function broadcast(v: Consent) {
  window.dispatchEvent(new CustomEvent<Consent>('ile-consent', { detail: v }))
}

export default function CookieBanner() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem(KEY) as Consent | null
    if (stored) {
      broadcast(stored)
      return
    }
    // Give the page a beat to render before we pop the banner in
    const t = setTimeout(() => setShow(true), 900)
    return () => clearTimeout(t)
  }, [])

  const decide = (v: Consent) => {
    localStorage.setItem(KEY, v)
    broadcast(v)
    setShow(false)
  }

  if (!show) return null

  return (
    <div className="ile-cookie" role="dialog" aria-live="polite" aria-label="Cookie consent">
      <div className="ile-cookie-body">
        <p>
          We use cookies to understand how visitors use our site and to make it better. Analytics load only after you accept.{' '}
          <Link href="/privacy-policy/">Read our privacy policy →</Link>
        </p>
        <div className="ile-cookie-actions">
          <button type="button" className="ile-btn ile-btn--ghost ile-btn--sm" onClick={() => decide('denied')}>Decline</button>
          <button type="button" className="ile-btn ile-btn--primary ile-btn--sm" onClick={() => decide('granted')}>Accept All</button>
        </div>
      </div>
    </div>
  )
}
