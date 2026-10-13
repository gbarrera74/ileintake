import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { sessionEmail } from '@/lib/portal/session'
import LoginForm from '@/app/portal/login/LoginForm'

export const metadata: Metadata = { title: 'Staff Sign In' }

export default async function StaffLoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  if (await sessionEmail('staff')) redirect('/staff/')
  const { expired } = await searchParams
  return (
    <section className="ilpo-login">
      <div className="ilpo-login-card ilpo-login-card--staff">
        <span className="ile-eyebrow">ILE Staff</span>
        <h1>Management sign-in</h1>
        <p className="ilpo-muted">For ILE staff only. Enter your staff email and we&apos;ll send you a secure sign-in link. Staff sessions last 12 hours.</p>
        {expired && <p className="ilpo-alert">That sign-in link has expired or was already used. Request a new one below.</p>}
        <LoginForm scope="staff" />
        <p className="ilpo-small">Families sign in at <Link href="/portal/login/">irishlifeexperience.com → Login</Link>.</p>
      </div>
    </section>
  )
}
