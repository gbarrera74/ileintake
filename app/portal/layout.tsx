import type { Metadata } from 'next'

// Private family area: never indexed, always rendered per request.
export const metadata: Metadata = {
  title: { default: 'Family Dashboard', template: '%s | ILE Family Dashboard' },
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}
export const dynamic = 'force-dynamic'

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return <main className="ilpo">{children}</main>
}
