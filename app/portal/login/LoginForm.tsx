'use client'

import { useActionState } from 'react'
import { requestLink, type LoginState } from '@/lib/portal/actions'

export default function LoginForm({ scope }: { scope: 'family' | 'staff' }) {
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
      <input type="hidden" name="scope" value={scope} />
      <label htmlFor="ilpo-email">Email address</label>
      <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder="you@example.com" />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>
        {pending ? 'Sending…' : 'Email me a sign-in link'}
      </button>
      {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
    </form>
  )
}
