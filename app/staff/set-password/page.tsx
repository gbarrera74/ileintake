import type { Metadata } from 'next'
import Link from 'next/link'
import { peekLoginToken, MIN_PASSWORD } from '@/lib/portal/session'
import SetPasswordForm from './SetPasswordForm'

export const metadata: Metadata = { title: 'Set your password' }

// Where the emailed link lands. The link is only used up when the form is saved,
// so an email scanner opening it first can't spoil it.
export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = '' } = await searchParams
  const good = !!t && await peekLoginToken('staff-setup', t)
  return (
    <section className="ilpo-login">
      <div className="ilpo-login-card">
        <span className="ile-eyebrow">ILE Staff dashboard</span>
        <h1>Set Your Password</h1>
        {good
          ? <SetPasswordForm token={t} min={MIN_PASSWORD} />
          : <p className="ilpo-alert">This link has expired or was already used. <Link href="/login/?as=staff">Go to staff sign-in</Link> and choose &ldquo;First time, or forgot your password?&rdquo; for a new one.</p>}
      </div>
    </section>
  )
}
