import type { Metadata, Viewport } from 'next'
import { testMode } from '@/lib/portal/testmode'
import { appMetadata, appViewport } from '@/lib/portal/appMeta'
import InstallApp from '@/components/InstallApp'

// Private family area: never indexed, always rendered per request.
export const metadata: Metadata = {
  ...appMetadata,
  title: { default: 'Family Dashboard', template: '%s | ILE Family Dashboard' },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}
export const viewport: Viewport = appViewport
export const dynamic = 'force-dynamic'

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="ilpo">
      {testMode() && <div className="ilpo-testbar">TEST SITE — sample data only. Nothing here is real or live.</div>}
      <InstallApp />
      {children}
    </main>
  )
}
