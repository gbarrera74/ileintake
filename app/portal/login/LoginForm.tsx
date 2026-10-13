'use client'

import { useActionState } from 'react'
import { requestLink, type LoginState } from '@/lib/portal/actions'

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(requestLink, { status: 'idle' })

  if (state.status === 'sent') {
    return <p className="ilpo-success" role="status">{state.message}</p>
  }

  return (
    <form action={action} className="ilpo-login-form">
      <label htmlFor="ilpo-email">Email address</label>
      <input id="ilpo-email" name="email" type="email" className="ilm-input" required autoComplete="email" placeholder="you@example.com" />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>
        {pending ? 'Sending…' : 'Email me a sign-in link'}
      </button>
      {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
    </form>
  )
}
