'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { logFormError } from '@/lib/forms/logger'
import { LEAD_NAME_KEY } from '@/components/ThankYouGreeting'

// Submits to /api/lead — appends to .lead-log.jsonl and optionally forwards
// to HubSpot (the "Website - Request Information" form; see app/api/lead/route.ts).
// Success goes to /thank-you/.
export default function LeadForm() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  return (
    <form className="ilm-form" onSubmit={async (e) => {
      e.preventDefault()
      if (busy) return
      setBusy(true); setErr(null)
      const f = e.currentTarget as HTMLFormElement
      const fd = new FormData(f)
      const payload = {
        firstName: String(fd.get('firstName') ?? ''),
        lastName:  String(fd.get('lastName') ?? ''),
        email:     String(fd.get('email') ?? ''),
        phone:     String(fd.get('phone') ?? ''),
        programYear: String(fd.get('programYear') ?? ''),
        studentGrade: String(fd.get('grade') ?? ''),
        company:   String(fd.get('ile_trap') ?? ''),
      }
      try {
        const res = await fetch('/api/lead/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        try { sessionStorage.setItem(LEAD_NAME_KEY, payload.firstName.trim()) } catch { /* private mode */ }
        router.push('/thank-you/')
      } catch (e) {
        logFormError('home-lead', e, undefined, payload)
        setErr("Sorry, we couldn't send that just now. Please e-mail info@irishlifeexperience.com or try again.")
        setBusy(false)
      }
    }}>
      <h3>Request Program Info</h3>
      <p className="ilm-form-sub">Tell us a little about your student and we&apos;ll send the details.</p>

      <div className="ilm-form-row">
        <div className="ilm-field">
          <label htmlFor="lf-first">First Name <span className="req">*</span></label>
          <input id="lf-first" name="firstName" className="ilm-input" required autoComplete="given-name" />
        </div>
        <div className="ilm-field">
          <label htmlFor="lf-last">Last Name <span className="req">*</span></label>
          <input id="lf-last" name="lastName" className="ilm-input" required autoComplete="family-name" />
        </div>
      </div>

      <div className="ilm-form-row">
        <div className="ilm-field">
          <label htmlFor="lf-email">E-mail <span className="req">*</span></label>
          <input id="lf-email" name="email" type="email" className="ilm-input" required autoComplete="email" />
        </div>
        <div className="ilm-field">
          <label htmlFor="lf-phone">Phone <span className="req">*</span></label>
          <input id="lf-phone" name="phone" type="tel" className="ilm-input" required autoComplete="tel" />
        </div>
      </div>

      <div className="ilm-form-row">
        <div className="ilm-field">
          <label htmlFor="lf-year">Program Year <span className="req">*</span></label>
          <select id="lf-year" name="programYear" className="ilm-input" required defaultValue="">
            <option value="" disabled>Select…</option>
            <option>Summer 2027</option>
            <option>Summer 2028</option>
            <option>Summer 2029</option>
          </select>
        </div>
        <div className="ilm-field">
          <label htmlFor="lf-grade">Student Grade <span className="req">*</span></label>
          <select id="lf-grade" name="grade" className="ilm-input" required defaultValue="">
            <option value="" disabled>Select…</option>
            <option>8th</option>
            <option>9th</option>
            <option>10th</option>
            <option>11th</option>
            <option>12th</option>
          </select>
        </div>
      </div>

      {/* honeypot — bots fill hidden fields; humans never see it */}
      <input type="text" name="ile_trap" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />

      <button type="submit" className="ile-btn ile-btn--primary" disabled={busy} aria-busy={busy}>
        {busy ? 'Sending…' : 'Send My Request'}
      </button>
      {err && <p className="ilm-form-error" role="alert">{err}</p>}
      <p className="ilm-form-note">We respect your privacy. Your information is never shared or sold.</p>
    </form>
  )
}
