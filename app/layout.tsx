import type { Metadata } from 'next'
import './globals.css'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { Quicksand, Open_Sans, Permanent_Marker } from 'next/font/google'
import CookieBanner from '@/components/CookieBanner'
import TrackingScripts from '@/components/TrackingScripts'
import JsonLd from '@/lib/seo/JsonLd'
import { organization, website } from '@/lib/seo/schemas'

import { SITE_URL, IS_PRODUCTION } from '@/lib/seo/site'

// Self-hosted at build time by next/font: no request to Google, preloaded, and no
// late font swap holding back the first paint of the hero headline.
const fontHead = Quicksand({ subsets: ['latin'], variable: '--ff-head', display: 'swap' })
const fontBody = Open_Sans({ subsets: ['latin'], style: ['normal', 'italic'], variable: '--ff-body', display: 'swap' })
const fontScript = Permanent_Marker({ subsets: ['latin'], weight: '400', variable: '--ff-script', display: 'swap' })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Irish Life Experience | Summer Study Abroad in Ireland for High Schoolers',
    template: '%s | Irish Life Experience',
  },
  description:
    'The Irish Life Experience is a 25-day summer study-abroad program in Ireland for North American high school students — culture, classes, and guided tours across Waterford, Dublin, Killarney, and Galway. Céad Míle Fáilte!',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'Irish Life Experience',
    title: 'Irish Life Experience | Summer Study Abroad in Ireland',
    description:
      'A 25-day summer program in Ireland for high school students — culture, education, travel, safety, and fun across Waterford, Dublin, Killarney, and Galway.',
    // OG image is auto-generated from app/opengraph-image.tsx
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Irish Life Experience | Summer Study Abroad in Ireland',
    description: 'A 25-day summer program in Ireland for North American high school students.',
  },
  robots: IS_PRODUCTION
    ? { index: true, follow: true }
    : { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fontHead.variable} ${fontBody.variable} ${fontScript.variable}`}>
      <body>
        <a href="#site-content" className="ile-skip">Skip to main content</a>
        <Header />
        <div id="site-content" tabIndex={-1}>{children}</div>
        <Footer />
        <CookieBanner />
        <TrackingScripts />
        <JsonLd data={organization()} />
        <JsonLd data={website()} />
      </body>
    </html>
  )
}
