'use client'

import Script from 'next/script'
import { useEffect, useState } from 'react'

const GA4_ID     = process.env.NEXT_PUBLIC_GA4_ID     // e.g. G-XXXXXXX
const GADS_ID    = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID // e.g. AW-XXXXXXXXXX
const META_PIXEL = process.env.NEXT_PUBLIC_META_PIXEL_ID // e.g. 1234567890

// Loads GA4 / Google Ads / Meta Pixel only AFTER the visitor has granted
// consent (via CookieBanner). Ships nothing at all when no IDs are set —
// so on staging/local you just see zero third-party requests.
export default function TrackingScripts() {
  const [ok, setOk] = useState<boolean>(false)

  useEffect(() => {
    const initial = (typeof window !== 'undefined' && localStorage.getItem('ile-consent-v1')) as 'granted' | 'denied' | null
    if (initial === 'granted') setOk(true)
    const onConsent = (e: Event) => setOk((e as CustomEvent).detail === 'granted')
    window.addEventListener('ile-consent', onConsent)
    return () => window.removeEventListener('ile-consent', onConsent)
  }, [])

  if (!ok) return null

  return (
    <>
      {GA4_ID && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`} strategy="afterInteractive" />
          <Script id="ga4-init" strategy="afterInteractive">{`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA4_ID}', { anonymize_ip: true });
            ${GADS_ID ? `gtag('config', '${GADS_ID}');` : ''}
          `}</Script>
        </>
      )}
      {META_PIXEL && (
        <Script id="meta-pixel" strategy="afterInteractive">{`
          !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
          n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
          document,'script','https://connect.facebook.net/en_US/fbevents.js');
          fbq('init', '${META_PIXEL}');
          fbq('track', 'PageView');
        `}</Script>
      )}
    </>
  )
}
