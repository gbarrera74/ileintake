'use client'

import { useRef, useState } from 'react'
import { SECTIONS, FIELDS, type Field } from '@/lib/forms/application'
import { logFormError } from '@/lib/forms/logger'

// POSTs to /api/apply, which emails the application to the team and sends the
// contact details to HubSpot. Field definitions live in lib/forms/application.ts.
export default function ApplicationForm() {
  const [sent, setSent] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  if (sent) {
    return (
      <div className="ilm-form ilf-form" role="status">
        <div className="ilm-form-success">
          <span className="chk">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          </span>
          <h3>Go raibh maith agat, {sent}!</h3>
          <p>Your application is in. Our team will be in touch within a few days about your recommendations, transcript, and the $600 deposit that reserves your spot.</p>
        </div>
      </div>
    )
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const f = e.currentTarget
    // Radio groups and checkbox groups need their own "required" check.
    const missingGroup = FIELDS.find((fd) => fd.required && (fd.type === 'radio') && !f.querySelector(`input[name="${fd.name}"]:checked`))
    if (!f.checkValidity() || missingGroup) {
      f.reportValidity()
      if (missingGroup) {
        setErr(`Please answer “${missingGroup.label}”.`)
        f.querySelector<HTMLInputElement>(`input[name="${missingGroup.name}"]`)?.focus()
      }
      return
    }
    setBusy(true); setErr(null)
    const fd = new FormData(f)
    const payload: Record<string, string | string[]> = { company: String(fd.get('company') ?? '') }
    for (const field of FIELDS) {
      payload[field.name] = field.type === 'checkbox' ? fd.getAll(field.name).map(String) : String(fd.get(field.name) ?? '')
    }
    try {
      const res = await fetch('/api/apply/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      const data = (await res.json().catch(() => ({}))) as { error?: string; invalid?: string[] }
      if (!res.ok) {
        if (data.invalid?.length) {
          const first = FIELDS.find((x) => x.name === data.invalid![0])
          formRef.current?.querySelector<HTMLElement>(`[name="${data.invalid[0]}"]`)?.focus()
          throw Object.assign(new Error(`invalid: ${data.invalid.join(',')}`), { userMessage: `Please check “${first?.label ?? data.invalid[0]}”.` })
        }
        throw Object.assign(new Error(`HTTP ${res.status}`), { userMessage: data.error })
      }
      setSent(String(payload.firstName))
      window.scrollTo({ top: (formRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 120, behavior: 'smooth' })
    } catch (e) {
      // Report the failure without the applicant's details.
      logFormError('apply', e)
      setErr((e as { userMessage?: string }).userMessage ?? 'Sorry — we couldn’t submit your application just now. Please try again, or email info@irishlifeexperience.com.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} className="ilm-form ilf-form" onSubmit={onSubmit}>
      <h3>ILE Application</h3>
      <p className="ilm-form-sub">Fields marked <span className="req">*</span> are required. It takes about 20 minutes — the essay questions are the longest part.</p>

      {SECTIONS.map((s, i) => (
        <fieldset key={s.title} className="ilf-section">
          <legend><span className="ilf-step">{i + 1}</span>{s.title}</legend>
          {s.intro && <p className="ilf-intro">{s.intro}</p>}
          <div className="ilf-grid">
            {s.fields.map((f) => <FieldInput key={f.name} f={f} />)}
          </div>
        </fieldset>
      ))}

      <input type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={busy} aria-busy={busy}>
        {busy ? 'Submitting…' : 'Submit My Application'}
      </button>
      {err && <p className="ilm-form-error" role="alert">{err}</p>}
      <p className="ilm-form-note">Your application goes straight to the ILE team. We respect your privacy — your information is never shared or sold.</p>
    </form>
  )
}

function FieldInput({ f }: { f: Field }) {
  const id = `ap-${f.name}`
  const span = `ilf-span-${f.type === 'textarea' ? 6 : f.span ?? 6}`
  const req = f.required ? <span className="req">*</span> : null

  if (f.type === 'radio' || f.type === 'checkbox') {
    return (
      <fieldset className={`ilm-field ilf-choice ${span}`}>
        <legend>{f.label} {req}</legend>
        <div className="ilf-options">
          {f.options!.map((o) => (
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
      {f.type === 'textarea' ? (
        <textarea id={id} name={f.name} className="ilm-input" required={f.required} rows={4} maxLength={f.max} placeholder={f.placeholder} style={{ resize: 'vertical' }} />
      ) : f.type === 'select' ? (
        <select id={id} name={f.name} className="ilm-input" required={f.required} defaultValue="">
          <option value="" disabled>Select…</option>
          {f.options!.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      ) : (
        <input id={id} name={f.name} type={f.type} className="ilm-input" required={f.required} placeholder={f.placeholder} autoComplete={f.autoComplete} maxLength={300} />
      )}
    </div>
  )
}
