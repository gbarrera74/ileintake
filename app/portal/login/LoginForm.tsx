'use client'

import { useActionState, useState } from 'react'
import { requestCode, verifyCode, staffSignIn, staffVerifyMfa, staffFinishSignIn, requestStaffPasswordLink, type CodeState, type LoginState, type PasswordLinkState } from '@/lib/portal/actions'
import Clover from '@/components/Clover'

// The one sign-in form behind the site's Login button. Families enter their email
// and get a 6-digit code. Staff switch to email and password with the small clover
// in the corner (or a bookmarked /login/?as=staff). Hiding it only keeps it out of
// families' way: only approved staff emails can ever have a password.
export default function LoginForm({ staff, onStaff, next }: { staff: boolean; onStaff: (staff: boolean) => void; next?: string }) {
  if (staff) return <StaffForm onBack={() => onStaff(false)} />
  return (
    <>
      <FamilyForm next={next} />
      <button type="button" className="ilpo-staffdoor" onClick={() => onStaff(true)} aria-label="Staff sign-in" title="Staff sign-in">
        <Clover size={18} />
      </button>
    </>
  )
}

function FamilyForm({ next }: { next?: string }) {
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
          {next && <input type="hidden" name="next" value={next} />}
          <label htmlFor="ilpo-code">6-Digit Code</label>
          <input id="ilpo-code" name="code" className="ilm-input ilpo-code-input" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={7} autoFocus />
          <button type="submit" className="ile-btn ile-btn--primary" disabled={verifying} aria-busy={verifying}>{verifying ? 'Checking…' : 'Sign In'}</button>
          {checked.status === 'error' && <p className="ilm-form-error" role="alert">{checked.message}</p>}
        </form>
        <form action={request} className="ilpo-code-again">
          <input type="hidden" name="email" value={sent.email} />
          <input type="hidden" name="resend" value="1" />
          <button type="submit" className="ilpo-linkbtn ilpo-back" disabled={sending}>{sending ? 'Sending…' : 'Send a New Code'}</button>
          <button type="button" className="ilpo-linkbtn ilpo-back" onClick={() => setChanging(true)}>Use a Different E-mail</button>
        </form>
      </>
    )
  }

  return (
    <>
      <p className="ilpo-muted">Enter your e-mail and we&apos;ll send you a 6-digit code, so there&apos;s no password to remember.</p>
      <form action={(fd) => { setChanging(false); request(fd) }} className="ilpo-login-form">
        <label htmlFor="ilpo-email">E-mail Address</label>
        <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder="you@example.com" />
        <button type="submit" className="ile-btn ile-btn--primary" disabled={sending} aria-busy={sending}>{sending ? 'Sending…' : 'E-mail Me a Code'}</button>
        {sent.status === 'error' && <p className="ilm-form-error" role="alert">{sent.message}</p>}
      </form>
    </>
  )
}

// Step 2 of staff sign-in: the authenticator app. The first time, it also shows the QR code and recovery codes.
function MfaStep({ state, onCancel }: { state: LoginState; onCancel: () => void }) {
  const [checked, verify, verifying] = useActionState<LoginState, FormData>(staffVerifyMfa, { status: 'idle' })
  // Each answer from the server replaces the last: show the newest, falling back to the one that brought us here.
  const now = checked.status === 'idle' ? state : checked
  const [finished, finish, finishing] = useActionState<LoginState, FormData>(staffFinishSignIn, { status: 'idle' })

  if (now.status === 'recovery') {
    return (
      <div className="ilpo-login-form">
        <p className="ilpo-success" role="status">Your authenticator is set up.</p>
        <p className="ilpo-staffnote"><strong>Save these recovery codes</strong> somewhere safe, like your password manager. Each works once if you lose your phone. They won&apos;t be shown again.</p>
        <ul className="ilpo-recovery">{now.codes?.map((c) => <li key={c}><code>{c}</code></li>)}</ul>
        <form action={finish} className="ilpo-login-form">
          <input type="hidden" name="mfa" value={now.mfa} />
          <button type="submit" className="ile-btn ile-btn--primary" disabled={finishing} aria-busy={finishing}>{finishing ? 'Opening…' : 'I’ve Saved Them, Open the Dashboard'}</button>
          {finished.status === 'error' && <p className="ilm-form-error" role="alert">{finished.message}</p>}
        </form>
      </div>
    )
  }
  if (now.status === 'error' || !now.mfa) {
    return (
      <div className="ilpo-login-form">
        <p className="ilm-form-error" role="alert">{now.message ?? 'That sign-in timed out. Please sign in again.'}</p>
        <button type="button" className="ilpo-linkbtn ilpo-back" onClick={onCancel}>← Back to Staff Sign-In</button>
      </div>
    )
  }
  return (
    <form action={verify} className="ilpo-login-form">
      <input type="hidden" name="mfa" value={now.mfa} />
      {now.status === 'enroll' ? (
        <>
          <p className="ilpo-staffnote">Staff sign-in needs a second step. Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…), then type the 6-digit code it shows.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {now.qr && <img src={now.qr} alt="QR code for your authenticator app" width={220} height={220} className="ilpo-qr" />}
          <p className="ilpo-small">Can&apos;t scan? Enter this key instead: <code>{now.secret}</code></p>
        </>
      ) : (
        <p className="ilpo-staffnote">Open your authenticator app and enter the 6-digit code for ILE.</p>
      )}
      <label htmlFor="ilpo-mfa">{now.status === 'enroll' ? '6-Digit Code' : '6-Digit Code (Or a recovery code)'}</label>
      <input id="ilpo-mfa" name="code" className="ilm-input ilpo-code-input" required inputMode="text" autoComplete="one-time-code" maxLength={12} autoFocus />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={verifying} aria-busy={verifying}>{verifying ? 'Checking…' : now.status === 'enroll' ? 'Finish Setup and Sign In' : 'Sign In'}</button>
      {now.message && <p className="ilm-form-error" role="alert">{now.message}</p>}
      <button type="button" className="ilpo-linkbtn ilpo-back" onClick={onCancel}>← Start Over</button>
    </form>
  )
}

function StaffForm({ onBack }: { onBack: () => void }) {
  const [signedIn, signIn, signingIn] = useActionState<LoginState, FormData>(staffSignIn, { status: 'idle' })
  const [restart, setRestart] = useState(0)
  const [link, askLink, asking] = useActionState<PasswordLinkState, FormData>(requestStaffPasswordLink, { status: 'idle' })
  const [setting, setSetting] = useState(false)

  if (setting) {
    if (link.status === 'sent') {
      return (
        <div className="ilpo-success" role="status">
          <p style={{ margin: 0 }}>{link.message}</p>
          {link.testLink && <a href={link.testLink} className="ile-btn ile-btn--primary ile-btn--sm" style={{ marginTop: 12 }}>Set Password (Test Site)</a>}
        </div>
      )
    }
    return (
      <form action={askLink} className="ilpo-login-form">
        <p className="ilpo-staffnote">Create or reset your Staff password. We&apos;ll e-mail you a link.</p>
        <label htmlFor="ilpo-email">Staff E-mail</label>
        <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder="you@irishlifeexperience.com" />
        <button type="submit" className="ile-btn ile-btn--primary" disabled={asking} aria-busy={asking}>{asking ? 'Sending…' : 'E-mail Me a Link'}</button>
        {link.status === 'error' && <p className="ilm-form-error" role="alert">{link.message}</p>}
        <button type="button" className="ilpo-linkbtn ilpo-back" onClick={() => setSetting(false)}>← Back to Staff Sign-In</button>
      </form>
    )
  }

  if ((signedIn.status === 'mfa' || signedIn.status === 'enroll') && restart === 0) {
    return <MfaStep state={signedIn} onCancel={() => setRestart(1)} />
  }

  return (
    <form action={(fd) => { setRestart(0); signIn(fd) }} className="ilpo-login-form">
      <label htmlFor="ilpo-email">Staff E-mail</label>
      <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="username" placeholder="you@irishlifeexperience.com" />
      <label htmlFor="ilpo-password">Password</label>
      <input id="ilpo-password" name="password" type="password" className="ilm-input" required autoComplete="current-password" />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={signingIn} aria-busy={signingIn}>{signingIn ? 'Signing in…' : 'Sign In'}</button>
      {signedIn.status === 'error' && <p className="ilm-form-error" role="alert">{signedIn.message}</p>}
      <button type="button" className="ilpo-linkbtn ilpo-back" onClick={() => setSetting(true)}>First time, or forgot your password?</button>
      <button type="button" className="ilpo-linkbtn ilpo-back" onClick={onBack}>← Back to Family Login</button>
    </form>
  )
}
