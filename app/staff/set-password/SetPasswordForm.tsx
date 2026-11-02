'use client'

import { useActionState } from 'react'
import { setStaffPassword, type LoginState } from '@/lib/portal/actions'

export default function SetPasswordForm({ token, min }: { token: string; min: number }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(setStaffPassword, { status: 'idle' })
  return (
    <form action={action} className="ilpo-login-form">
      <input type="hidden" name="t" value={token} />
      <label htmlFor="ilpo-new">New password (at least {min} characters)</label>
      <input id="ilpo-new" name="password" type="password" className="ilm-input" required minLength={min} autoComplete="new-password" />
      <label htmlFor="ilpo-confirm">Type it again</label>
      <input id="ilpo-confirm" name="confirm" type="password" className="ilm-input" required minLength={min} autoComplete="new-password" />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>{pending ? 'Saving…' : 'Save and sign in'}</button>
      {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
    </form>
  )
}
