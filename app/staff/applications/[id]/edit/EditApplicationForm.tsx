'use client'

import { startTransition, useActionState } from 'react'
import Link from 'next/link'
import { SECTIONS, type Field } from '@/lib/forms/application'
import { saveApplicationEdits, type EditApplicationState } from '@/lib/portal/actions'

export default function EditApplicationForm({ id, answers }: { id: string; answers: Record<string, string> }) {
  const [state, action, pending] = useActionState<EditApplicationState, FormData>(saveApplicationEdits, { status: 'idle' })

  // Submitted by hand rather than through <form action>, which would clear the typed corrections if the server finds a problem.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(() => action(fd))
  }

  return (
    <form onSubmit={onSubmit}>
      <input type="hidden" name="id" value={id} />
      {SECTIONS.map((s) => (
        <div key={s.title} className="ilpo-card">
          <h2>{s.title}</h2>
          <div className="ilf-grid">
            {s.fields.map((f) => <EditField key={f.name} f={f} value={answers[f.name] ?? ''} invalid={state.invalid?.includes(f.name)} />)}
          </div>
        </div>
      ))}
      <div className="ilpo-card ilpo-savebar">
        {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
        <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>{pending ? 'Saving…' : 'Save changes'}</button>
        <Link href={`/staff/applications/${id}/`} className="ile-btn ile-btn--ghost">Cancel</Link>
      </div>
    </form>
  )
}

function EditField({ f, value, invalid }: { f: Field; value: string; invalid?: boolean }) {
  const id = `ed-${f.name}`
  const span = `ilf-span-${f.type === 'textarea' ? 6 : f.span ?? 6}`
  // A required answer can't be emptied, but one that was already missing doesn't block other corrections.
  const required = Boolean(f.required && value)
  const req = f.required ? <span className="req">*</span> : null
  const picked = f.type === 'checkbox' ? value.split(', ').filter(Boolean) : [value]
  // Keep showing an answer that's no longer one of the choices.
  const options = [...new Set([...(f.options ?? []), ...picked.filter(Boolean)])]
  const shared = { id, name: f.name, className: 'ilm-input', required, defaultValue: value, 'aria-invalid': invalid || undefined }

  if (f.type === 'radio' || f.type === 'checkbox') {
    return (
      <fieldset className={`ilm-field ilf-choice ${span}`}>
        <legend>{f.label} {req}</legend>
        <div className="ilf-options">
          {options.map((o) => (
            <label key={o} className="ilf-option">
              <input type={f.type} name={f.name} value={o} defaultChecked={picked.includes(o)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      </fieldset>
    )
  }

  return (
    <div className={`ilm-field ${span}`}>
      <label htmlFor={id}>{f.label} {req}</label>
      {f.type === 'textarea' ? <textarea {...shared} rows={4} maxLength={f.max} style={{ resize: 'vertical' }} />
        : f.type === 'select' ? (
          <select {...shared}>
            <option value="" disabled={required}>Select…</option>
            {options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : <input {...shared} type={f.type} maxLength={300} autoComplete="off" />}
    </div>
  )
}
