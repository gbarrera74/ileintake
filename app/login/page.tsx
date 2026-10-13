import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { sessionEmail } from '@/lib/portal/session'
import { testMode } from '@/lib/portal/testmode'
import LoginForm from '@/app/portal/login/LoginForm'

// The page behind the site's Login button, for families and staff alike.
export const metadata: Metadata = {
  title: 'Log In',
  robots: { index: false, follow: false },
  alternates: { canonical: '/login/' },
}
export const dynamic = 'force-dynamic'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string; as?: string }> }) {
  const { expired, as } = await searchParams
  // Already signed in? Go straight to the right place.
  if (as !== 'staff' && await sessionEmail('family')) redirect('/portal/')
  if (as === 'staff' && await sessionEmail('staff')) redirect('/staff/')
  return (
    <main className="ilpo">
      {testMode() && <div className="ilpo-testbar">TEST SITE — sample data only. Nothing here is real or live.</div>}
      <section className="ilpo-login">
        <div className="ilpo-login-card ilpo-login-card--door">
          <span className="ile-eyebrow">Irish Life Experience</span>
          <h1>Log in</h1>
          <p className="ilpo-muted">Enter your email and we&apos;ll send you a secure sign-in link, so there&apos;s no password to remember.</p>
          {expired && <p className="ilpo-alert">That sign-in link has expired or was already used. Request a new one below.</p>}
          <LoginForm initial={as === 'staff' ? 'staff' : 'family'} />
          <p className="ilpo-small">Families: use the email on your application. Parents, guardians and enrolled students can each sign in with their own email. Not enrolled yet? <Link href="/apply/">Start your application</Link>.</p>
        </div>
      </section>
    </main>
  )
}
