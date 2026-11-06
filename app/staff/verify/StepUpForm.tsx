'use client'

import { useActionState } from 'react'
import { staffStepUp, type LoginState } from '@/lib/portal/actions'

export default function StepUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(staffStepUp, { status: 'idle' })
  return (
    <form action={action} className="ilpo-login-form">
      <input type="hidden" name="next" value={next} />
      <label htmlFor="ilpo-stepup">6-digit code (or a recovery code)</label>
      <input id="ilpo-stepup" name="code" className="ilm-input ilpo-code-input" required inputMode="text" autoComplete="one-time-code" maxLength={12} autoFocus />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>{pending ? 'Checking…' : 'Open the records'}</button>
      {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
    </form>
  )
}
