'use client'

import { useEffect, useSyncExternalStore } from 'react'

// Key the lead forms write the visitor's first name to just before they
// redirect here. Kept in sessionStorage (never the URL) so it stays on the device.
export const LEAD_NAME_KEY = 'ile-lead-first-name'

const noop = () => () => {}
function readName(): string {
  try { return sessionStorage.getItem(LEAD_NAME_KEY) ?? '' } catch { return '' }
}

/** "Thank you, Jane!" when we know the name, otherwise a plain thank-you. */
export default function ThankYouGreeting() {
  const name = useSyncExternalStore(noop, readName, () => '')

  // Report the conversion to whichever trackers the visitor consented to.
  useEffect(() => {
    const w = window as unknown as { gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void }
    w.gtag?.('event', 'generate_lead', { form: 'request-information' })
    w.fbq?.('track', 'Lead')
  }, [])

  return (
    <h1>
      {name ? <>Thank You, <em>{name}</em>!</> : <>Thank You for <em>Reaching Out</em>!</>}
    </h1>
  )
}
