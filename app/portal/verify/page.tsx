import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { peekLoginToken } from '@/lib/portal/session'
import { continueWithLink } from '@/lib/portal/actions'

export const metadata: Metadata = { title: 'Open your dashboard' }

// Where the button in an ILE email lands. The link is only used up when you press the button
// here, so mail scanners that open links ahead of you can't spoil it.
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = '' } = await searchParams
  if (!t || !(await peekLoginToken('family', t))) redirect('/login/?expired=1')
  return (
    <section className="ilpo-login">
      <div className="ilpo-login-card">
        <span className="ile-eyebrow">ILE family dashboard</span>
        <h1>Welcome back</h1>
        <p className="ilpo-muted">Press the button to open your family dashboard on this device.</p>
        <form action={continueWithLink} className="ilpo-login-form">
          <input type="hidden" name="t" value={t} />
          <button type="submit" className="ile-btn ile-btn--primary">Open my dashboard</button>
        </form>
        <p className="ilpo-small">Didn&apos;t ask for this? You can ignore it. Nothing happens until the button is pressed.</p>
      </div>
    </section>
  )
}
