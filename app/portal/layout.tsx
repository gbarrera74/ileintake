import type { Metadata } from 'next'
import { testMode } from '@/lib/portal/testmode'

// Private family area: never indexed, always rendered per request.
export const metadata: Metadata = {
  title: { default: 'Family Dashboard', template: '%s | ILE Family Dashboard' },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}
export const dynamic = 'force-dynamic'

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="ilpo">
      {testMode() && <div className="ilpo-testbar">TEST SITE — sample data only. Nothing here is real or live.</div>}
      {children}
    </main>
  )
}
