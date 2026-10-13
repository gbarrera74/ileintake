'use client'

import { useActionState } from 'react'
import { requestLink, type LoginState } from '@/lib/portal/actions'

// The one sign-in form behind the site's Login button: email first, then
// "Parent / Student" or "Staff", then the link is emailed. The link itself
// decides where it lands (family dashboard or staff management).
export default function LoginForm({ initial = 'family' }: { initial?: 'family' | 'staff' }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLink, { status: 'idle' })

  if (state.status === 'sent') {
    return (
      <div className="ilpo-success" role="status">
        <p style={{ margin: 0 }}>{state.message}</p>
        {state.testLink && <a href={state.testLink} className="ile-btn ile-btn--primary ile-btn--sm" style={{ marginTop: 12 }}>Sign in (test site)</a>}
      </div>
    )
  }

  return (
    <form action={action} className="ilpo-login-form">
      <label htmlFor="ilpo-email">Email address</label>
      <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder="you@example.com" />
      <fieldset className="ilpo-role">
        <legend>I am signing in as</legend>
        <label className="ilpo-role-opt">
          <input type="radio" name="scope" value="family" defaultChecked={initial !== 'staff'} required />
          <span><strong>Parent / Student</strong><em>Trip details, payments, forms and documents</em></span>
        </label>
        <label className="ilpo-role-opt">
          <input type="radio" name="scope" value="staff" defaultChecked={initial === 'staff'} />
          <span><strong>ILE Staff</strong><em>Management dashboard</em></span>
        </label>
      </fieldset>
      <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>
        {pending ? 'Sending…' : 'Email me a sign-in link'}
      </button>
      {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
    </form>
  )
}
