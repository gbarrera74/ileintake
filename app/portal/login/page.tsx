import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { sessionEmail } from '@/lib/portal/session'
import LoginForm from './LoginForm'

export const metadata: Metadata = { title: 'Sign In' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (await sessionEmail('family')) redirect('/portal/')
  const { expired } = await searchParams
  return (
    <section className="ilpo-login">
      <div className="ilpo-login-card">
        <span className="ile-eyebrow">Family Dashboard</span>
        <h1>Sign in to your trip</h1>
        <p className="ilpo-muted">
          Enter the email address you used on your application. We&apos;ll email you a secure link — no password needed.
        </p>
        {expired && <p className="ilpo-alert">That sign-in link has expired or was already used. Request a new one below.</p>}
        <LoginForm scope="family" />
        <p className="ilpo-small">
          Parents, guardians and enrolled students can all sign in with their own email. Not enrolled yet?{' '}
          <Link href="/apply/">Start your application</Link>.
        </p>
      </div>
    </section>
  )
}
