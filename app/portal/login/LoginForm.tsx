'use client'

import { useActionState, useState } from 'react'
import { requestLink, type LoginState } from '@/lib/portal/actions'
import Clover from '@/components/Clover'

// The one sign-in form behind the site's Login button. Families see just an
// email box. Staff switch to staff sign-in with the small clover in the corner
// (or a bookmarked /login/?as=staff). Hiding it only keeps it out of families'
// way: a staff link is still only ever sent to an approved staff email.
export default function LoginForm({ initial = 'family' }: { initial?: 'family' | 'staff' }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLink, { status: 'idle' })
  const [staff, setStaff] = useState(initial === 'staff')

  if (state.status === 'sent') {
    return (
      <div className="ilpo-success" role="status">
        <p style={{ margin: 0 }}>{state.message}</p>
        {state.testLink && <a href={state.testLink} className="ile-btn ile-btn--primary ile-btn--sm" style={{ marginTop: 12 }}>Sign in (test site)</a>}
      </div>
    )
  }

  return (
    <>
      <form action={action} className="ilpo-login-form">
        <input type="hidden" name="scope" value={staff ? 'staff' : 'family'} />
        {staff && <p className="ilpo-staffnote">ILE staff sign-in. Use your staff email.</p>}
        <label htmlFor="ilpo-email">{staff ? 'Staff email' : 'Email address'}</label>
        <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder={staff ? 'you@irishlifeexperience.com' : 'you@example.com'} />
        <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>
          {pending ? 'Sending…' : 'Email me a sign-in link'}
        </button>
        {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
        {staff && <button type="button" className="ilpo-linkbtn ilpo-back" onClick={() => setStaff(false)}>← Back to family login</button>}
      </form>
      {!staff && (
        <button type="button" className="ilpo-staffdoor" onClick={() => setStaff(true)} aria-label="Staff sign-in" title="Staff sign-in">
          <Clover size={18} />
        </button>
      )}
    </>
  )
}
