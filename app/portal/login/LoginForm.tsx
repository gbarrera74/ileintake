'use client'

import { useActionState, useState } from 'react'
import { requestCode, verifyCode, staffSignIn, requestStaffPasswordLink, type CodeState, type LoginState, type PasswordLinkState } from '@/lib/portal/actions'
import Clover from '@/components/Clover'

// The one sign-in form behind the site's Login button. Families enter their email
// and get a 6-digit code. Staff switch to email and password with the small clover
// in the corner (or a bookmarked /login/?as=staff). Hiding it only keeps it out of
// families' way: only approved staff emails can ever have a password.
export default function LoginForm({ initial = 'family' }: { initial?: 'family' | 'staff' }) {
  const [staff, setStaff] = useState(initial === 'staff')
  if (staff) return <StaffForm onBack={() => setStaff(false)} />
  return (
    <>
      <FamilyForm />
      <button type="button" className="ilpo-staffdoor" onClick={() => setStaff(true)} aria-label="Staff sign-in" title="Staff sign-in">
        <Clover size={18} />
      </button>
    </>
  )
}

function FamilyForm() {
  const [sent, request, sending] = useActionState<CodeState, FormData>(requestCode, { status: 'idle' })
  const [checked, verify, verifying] = useActionState<LoginState, FormData>(verifyCode, { status: 'idle' })
  const [changing, setChanging] = useState(false)

  if (sent.email && !changing) {
    return (
      <>
        {sent.status === 'code' && (
          <div className="ilpo-success" role="status">
            <p style={{ margin: 0 }}>{sent.message}</p>
            {sent.testCode && <strong className="ilpo-testcode">{sent.testCode}</strong>}
          </div>
        )}
        {sent.status === 'error' && <p className="ilm-form-error" role="alert">{sent.message}</p>}
        <form action={verify} className="ilpo-login-form">
          <input type="hidden" name="email" value={sent.email} />
          <label htmlFor="ilpo-code">6-digit code</label>
          <input id="ilpo-code" name="code" className="ilm-input ilpo-code-input" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} autoFocus />
          <button type="submit" className="ile-btn ile-btn--primary" disabled={verifying} aria-busy={verifying}>{verifying ? 'Checking…' : 'Sign in'}</button>
          {checked.status === 'error' && <p className="ilm-form-error" role="alert">{checked.message}</p>}
        </form>
        <form action={request} className="ilpo-code-again">
          <input type="hidden" name="email" value={sent.email} />
          <input type="hidden" name="resend" value="1" />
          <button type="submit" className="ilpo-linkbtn ilpo-back" disabled={sending}>{sending ? 'Sending…' : 'Send a new code'}</button>
          <button type="button" className="ilpo-linkbtn ilpo-back" onClick={() => setChanging(true)}>Use a different email</button>
        </form>
      </>
    )
  }

  return (
    <>
      <p className="ilpo-muted">Enter your email and we&apos;ll send you a 6-digit code, so there&apos;s no password to remember.</p>
      <form action={(fd) => { setChanging(false); request(fd) }} className="ilpo-login-form">
        <label htmlFor="ilpo-email">Email address</label>
        <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder="you@example.com" />
        <button type="submit" className="ile-btn ile-btn--primary" disabled={sending} aria-busy={sending}>{sending ? 'Sending…' : 'Email me a code'}</button>
        {sent.status === 'error' && <p className="ilm-form-error" role="alert">{sent.message}</p>}
      </form>
    </>
  )
}

function StaffForm({ onBack }: { onBack: () => void }) {
  const [signedIn, signIn, signingIn] = useActionState<LoginState, FormData>(staffSignIn, { status: 'idle' })
  const [link, askLink, asking] = useActionState<PasswordLinkState, FormData>(requestStaffPasswordLink, { status: 'idle' })
  const [setting, setSetting] = useState(false)

  if (setting) {
    if (link.status === 'sent') {
      return (
        <div className="ilpo-success" role="status">
          <p style={{ margin: 0 }}>{link.message}</p>
          {link.testLink && <a href={link.testLink} className="ile-btn ile-btn--primary ile-btn--sm" style={{ marginTop: 12 }}>Set password (test site)</a>}
        </div>
      )
    }
    return (
      <form action={askLink} className="ilpo-login-form">
        <p className="ilpo-staffnote">Create or reset your staff password. We&apos;ll email you a link.</p>
        <label htmlFor="ilpo-email">Staff email</label>
        <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder="you@irishlifeexperience.com" />
        <button type="submit" className="ile-btn ile-btn--primary" disabled={asking} aria-busy={asking}>{asking ? 'Sending…' : 'Email me a link'}</button>
        {link.status === 'error' && <p className="ilm-form-error" role="alert">{link.message}</p>}
        <button type="button" className="ilpo-linkbtn ilpo-back" onClick={() => setSetting(false)}>← Back to staff sign-in</button>
      </form>
    )
  }

  return (
    <form action={signIn} className="ilpo-login-form">
      <p className="ilpo-staffnote">ILE staff sign-in</p>
      <label htmlFor="ilpo-email">Staff email</label>
      <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="username" placeholder="you@irishlifeexperience.com" />
      <label htmlFor="ilpo-password">Password</label>
      <input id="ilpo-password" name="password" type="password" className="ilm-input" required autoComplete="current-password" />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={signingIn} aria-busy={signingIn}>{signingIn ? 'Signing in…' : 'Sign in'}</button>
      {signedIn.status === 'error' && <p className="ilm-form-error" role="alert">{signedIn.message}</p>}
      <button type="button" className="ilpo-linkbtn ilpo-back" onClick={() => setSetting(true)}>First time, or forgot your password?</button>
      <button type="button" className="ilpo-linkbtn ilpo-back" onClick={onBack}>← Back to family login</button>
    </form>
  )
}
