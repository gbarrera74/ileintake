'use client'

import { useEffect, useSyncExternalStore } from 'react'

// Keys the forms write the visitor's first name to just before they redirect
// to a thank-you page. Kept in sessionStorage (never the URL) so it stays on the device.
export const LEAD_NAME_KEY = 'ile-lead-first-name'
export const APPLY_NAME_KEY = 'ile-apply-first-name'

const noop = () => () => {}

const VARIANTS = {
  lead: {
    key: LEAD_NAME_KEY,
    named: (n: string) => <>Thank You, <em>{n}</em>!</>,
    fallback: <>Thank You for <em>Reaching Out</em>!</>,
  },
  application: {
    key: APPLY_NAME_KEY,
    named: (n: string) => <>You&apos;re On Your Way, <em>{n}</em>!</>,
    fallback: <>Your Application <em>Is In</em>!</>,
  },
}

/** "Thank you, Jane!" when we know the name, otherwise a plain thank-you. */
export default function ThankYouGreeting({ variant = 'lead' }: { variant?: keyof typeof VARIANTS }) {
  const v = VARIANTS[variant]
  const name = useSyncExternalStore(noop, () => {
    try { return sessionStorage.getItem(v.key) ?? '' } catch { return '' }
  }, () => '')

  // Report the conversion to whichever trackers the visitor consented to.
  useEffect(() => {
    const w = window as unknown as { gtag?: (...a: unknown[]) => void; fbq?: (...a: unknown[]) => void }
    if (variant === 'application') {
      w.gtag?.('event', 'submit_application', { form: 'application' })
      w.fbq?.('track', 'SubmitApplication')
    } else {
      w.gtag?.('event', 'generate_lead', { form: 'request-information' })
      w.fbq?.('track', 'Lead')
    }
  }, [variant])

  return <h1>{name ? v.named(name) : v.fallback}</h1>
}
