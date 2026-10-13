import type { Metadata } from 'next'
import { testMode } from '@/lib/portal/testmode'

// Staff management area: private, never indexed, rendered per request.
export const metadata: Metadata = {
  title: { default: 'ILE Management', template: '%s | ILE Management' },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}
export const dynamic = 'force-dynamic'

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="ilpo ilpo--staff">
      {testMode() && <div className="ilpo-testbar">TEST SITE — sample data only. Nothing here is real or live.</div>}
      {children}
    </main>
  )
}
