import type { Metadata, Viewport } from 'next'
import { testMode } from '@/lib/portal/testmode'
import { appMetadata, appViewport } from '@/lib/portal/appMeta'
import InstallApp from '@/components/InstallApp'

// Staff management area: private, never indexed, rendered per request.
export const metadata: Metadata = {
  ...appMetadata,
  title: { default: 'ILE Management', template: '%s | ILE Management' },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}
export const viewport: Viewport = appViewport
export const dynamic = 'force-dynamic'

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="ilpo ilpo--staff">
      {testMode() && <div className="ilpo-testbar">TEST SITE — sample data only. Nothing here is real or live.</div>}
      <InstallApp />
      {children}
    </main>
  )
}
