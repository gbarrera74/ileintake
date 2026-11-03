'use client'

import Script from 'next/script'
import { useSyncExternalStore } from 'react'

const GA4_ID     = process.env.NEXT_PUBLIC_GA4_ID     // e.g. G-XXXXXXX
const GADS_ID    = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID // e.g. AW-XXXXXXXXXX
const META_PIXEL = process.env.NEXT_PUBLIC_META_PIXEL_ID // e.g. 1234567890

// Consent lives in localStorage; CookieBanner fires 'ile-consent' after writing it.
function subscribe(onChange: () => void) {
  window.addEventListener('ile-consent', onChange)
  return () => window.removeEventListener('ile-consent', onChange)
}
const granted = () => localStorage.getItem('ile-consent-v1') === 'granted'

// Loads GA4 / Google Ads / Meta Pixel only AFTER the visitor has granted
// consent (via CookieBanner). Ships nothing at all when no IDs are set —
// so on staging/local you just see zero third-party requests.
export default function TrackingScripts() {
  // Server snapshot is false, so nothing ships in the HTML until the client confirms consent.
  const ok = useSyncExternalStore(subscribe, granted, () => false)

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
            // Blog CTA clicks: links carry data-track="<post-slug>:<top|mid|end>"
            // instead of utm_ params (internal UTMs restart the GA session).
            document.addEventListener('click', function (e) {
              var a = e.target && e.target.closest ? e.target.closest('a[data-track]') : null;
              if (!a) return;
              var t = (a.getAttribute('data-track') || '').split(':');
              gtag('event', 'blog_cta_click', { campaign: t[0], position: t[1] || '', link_url: a.href });
            }, true);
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
