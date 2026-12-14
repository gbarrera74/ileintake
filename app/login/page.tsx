import type { Metadata, Viewport } from 'next'
import { redirect } from 'next/navigation'
import { sessionEmail, familyNext } from '@/lib/portal/session'
import { testMode } from '@/lib/portal/testmode'
import { appMetadata, appViewport } from '@/lib/portal/appMeta'
import LoginScene from './LoginScene'

// The page behind the site's Login button, for families and staff alike.
export const metadata: Metadata = {
  ...appMetadata,
  title: 'Log In',
  robots: { index: false, follow: false },
  alternates: { canonical: '/login/' },
}
export const viewport: Viewport = appViewport
export const dynamic = 'force-dynamic'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string; as?: string; saved?: string; next?: string }> }) {
  const { expired, as, saved, next } = await searchParams
  // Already signed in? Go straight to the right place.
  if (as !== 'staff' && await sessionEmail('family')) redirect(familyNext(next))
  if (as === 'staff' && await sessionEmail('staff')) redirect('/staff/')
  return (
    <main className="ilpo ilpo--scene">
      {testMode() && <div className="ilpo-testbar">TEST SITE — sample data only. Nothing here is real or live.</div>}
      <LoginScene initial={as === 'staff' ? 'staff' : 'family'} expired={!!expired} saved={!!saved} next={familyNext(next)} />
    </main>
  )
}
