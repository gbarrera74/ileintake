'use client'

import { useState } from 'react'
import { logFormError } from '@/lib/forms/logger'

// POSTs to /api/contact, which emails the team and sends the contact to HubSpot.
export default function ContactForm() {
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (sent) {
    return (
      <div className="ilm-form">
        <div className="ilm-form-success">
          <span className="chk">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
          </span>
          <h3>Go raibh maith agat!</h3>
          <p>Thanks for reaching out — we&apos;ll get back to you within 1–2 business days.</p>
        </div>
      </div>
    )
  }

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
        message:   String(fd.get('message') ?? ''),
        company:   String(fd.get('ile_trap') ?? ''),
      }
      try {
        const res = await fetch('/api/contact/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        setSent(true)
      } catch (e) {
        logFormError('contact', e, undefined, payload)
        setErr("Sorry — we couldn't send that just now. Please email info@irishlifeexperience.com or try again.")
      } finally {
        setBusy(false)
      }
    }}>
      <h3>Get in Touch</h3>
      <p className="ilm-form-sub">Send us a note and a real person will reply.</p>
      <div className="ilm-form-row">
        <div className="ilm-field">
          <label htmlFor="cf-first">First Name <span className="req">*</span></label>
          <input id="cf-first" name="firstName" className="ilm-input" required autoComplete="given-name" />
        </div>
        <div className="ilm-field">
          <label htmlFor="cf-last">Last Name <span className="req">*</span></label>
          <input id="cf-last" name="lastName" className="ilm-input" required autoComplete="family-name" />
        </div>
      </div>
      <div className="ilm-field">
        <label htmlFor="cf-email">Email <span className="req">*</span></label>
        <input id="cf-email" name="email" type="email" className="ilm-input" required autoComplete="email" />
      </div>
      <div className="ilm-field">
        <label htmlFor="cf-phone">Phone <span className="req">*</span></label>
        <input id="cf-phone" name="phone" type="tel" className="ilm-input" required autoComplete="tel" />
      </div>
      <div className="ilm-field">
        <label htmlFor="cf-msg">Your Message <span className="req">*</span></label>
        <textarea id="cf-msg" name="message" className="ilm-input" required rows={5} style={{ resize: 'vertical' }} />
      </div>
      <input type="text" name="ile_trap" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
      <button type="submit" className="ile-btn ile-btn--primary" disabled={busy} aria-busy={busy}>
        {busy ? 'Sending…' : 'Send Message'}
      </button>
      {err && <p className="ilm-form-error" role="alert">{err}</p>}
      <p className="ilm-form-note">We respect your privacy. Your information is never shared or sold.</p>
    </form>
  )
}
