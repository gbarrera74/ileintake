'use client'

import { startTransition, useActionState } from 'react'
import Link from 'next/link'
import { SECTIONS, type Field } from '@/lib/forms/application'
import { addApplication, type AddApplicationState } from '@/lib/portal/actions'

export default function NewApplicationForm() {
  const [state, action, pending] = useActionState<AddApplicationState, FormData>(addApplication, { status: 'idle' })

  // Submitted by hand rather than through <form action>, which would clear what's been typed if the server finds a problem.
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(() => action(fd))
  }

  return (
    <form onSubmit={onSubmit}>
      {SECTIONS.map((s) => (
        <div key={s.title} className="ilpo-card">
          <h2>{s.title}</h2>
          {s.intro && <p className="ilpo-small" style={{ marginTop: 0 }}>{s.intro}</p>}
          <div className="ilf-grid">
            {s.fields.map((f) => <NewField key={f.name} f={f} invalid={state.invalid?.includes(f.name)} />)}
          </div>
        </div>
      ))}
      <div className="ilpo-card ilpo-savebar">
        {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
        <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>{pending ? 'Saving…' : 'Add Application'}</button>
        <Link href="/staff/applications/" className="ile-btn ile-btn--ghost">Cancel</Link>
      </div>
    </form>
  )
}

function NewField({ f, invalid }: { f: Field; invalid?: boolean }) {
  const id = `new-${f.name}`
  const span = `ilf-span-${f.type === 'textarea' ? 6 : f.span ?? 6}`
  const req = f.required ? <span className="req">*</span> : null
  const shared = { id, name: f.name, className: 'ilm-input', required: f.required, 'aria-invalid': invalid || undefined }

  if (f.type === 'radio' || f.type === 'checkbox') {
    return (
      <fieldset className={`ilm-field ilf-choice ${span}`}>
        <legend>{f.label} {req}</legend>
        <div className="ilf-options">
          {(f.options ?? []).map((o) => (
            <label key={o} className="ilf-option">
              <input type={f.type} name={f.name} value={o} />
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
      {f.type === 'textarea' ? <textarea {...shared} rows={4} maxLength={f.max} placeholder={f.placeholder} style={{ resize: 'vertical' }} />
        : f.type === 'select' ? (
          <select {...shared} defaultValue="">
            <option value="" disabled={f.required}>Select…</option>
            {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ) : <input {...shared} type={f.type} maxLength={300} placeholder={f.placeholder} autoComplete="off" />}
    </div>
  )
}
