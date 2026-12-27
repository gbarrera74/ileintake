'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { logFormError } from '@/lib/forms/logger'
import { SITE } from '@/lib/seo/schemas'
import { LEAD_NAME_KEY } from '@/components/ThankYouGreeting'

// Hero "Request Information" button. Opens a short form in a modal <dialog>
// that POSTs to /api/lead (logged, then forwarded to HubSpot), plus a link to
// book a consultation on Taryn's calendar. Success goes to /thank-you/.
export default function RequestInfo() {
  const dialog = useRef<HTMLDialogElement>(null)
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const close = () => dialog.current?.close()

  const consult = SITE.consultationUrl && (
    <a className="ilm-ri-consult" href={SITE.consultationUrl} target="_blank" rel="noopener noreferrer">
      <span className="ic" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
      </span>
      <span><strong>Prefer to talk?</strong> Book a free consultation with Taryn</span>
    </a>
  )

  return (
    <>
      <button type="button" className="ile-btn ile-btn--light" onClick={() => dialog.current?.showModal()}>
        Request Information
      </button>

      <dialog
        ref={dialog}
        className="ilm-ri-dialog"
        aria-labelledby="ri-title"
        // Click on the backdrop (the dialog element itself, outside the form card) closes it.
        onClick={(e) => { if (e.target === e.currentTarget) close() }}
      >
        <div className="ilm-form">
          <button type="button" className="ilm-ri-close" aria-label="Close" onClick={close}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>

          <form onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            setBusy(true); setErr(null)
            const fd = new FormData(e.currentTarget)
            const payload = {
              firstName: String(fd.get('firstName') ?? ''),
              lastName:  String(fd.get('lastName') ?? ''),
              email:     String(fd.get('email') ?? ''),
              phone:     String(fd.get('phone') ?? ''),
              message:   String(fd.get('message') ?? ''),
              company:   String(fd.get('ile_trap') ?? ''),
              source:    'hero-request-info',
            }
            try {
              const res = await fetch('/api/lead/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
              if (!res.ok) throw new Error(`HTTP ${res.status}`)
              try { sessionStorage.setItem(LEAD_NAME_KEY, payload.firstName.trim()) } catch { /* private mode */ }
              router.push('/thank-you/')
            } catch (e) {
              logFormError('hero-request-info', e, undefined, payload)
              setErr("Sorry, we couldn't send that just now. Please e-mail info@irishlifeexperience.com or try again.")
              setBusy(false)
            }
          }}>
            <Image className="ilm-ri-logo" src="/images/ile-logo.png" alt="Irish Life Experience" width={1040} height={436} />
            <h3 id="ri-title">Request Information</h3>
            <p className="ilm-form-sub">Leave your details and we&apos;ll send you everything about the program.</p>

            <div className="ilm-form-row">
              <div className="ilm-field">
                <label htmlFor="ri-first">First Name <span className="req">*</span></label>
                <input id="ri-first" name="firstName" className="ilm-input" required autoComplete="given-name" />
              </div>
              <div className="ilm-field">
                <label htmlFor="ri-last">Last Name <span className="req">*</span></label>
                <input id="ri-last" name="lastName" className="ilm-input" required autoComplete="family-name" />
              </div>
            </div>
            <div className="ilm-field">
              <label htmlFor="ri-email">E-mail <span className="req">*</span></label>
              <input id="ri-email" name="email" type="email" className="ilm-input" required autoComplete="email" />
            </div>
            <div className="ilm-field">
              <label htmlFor="ri-phone">Phone <span className="req">*</span></label>
              <input id="ri-phone" name="phone" type="tel" className="ilm-input" required autoComplete="tel" />
            </div>
            <div className="ilm-field">
              <label htmlFor="ri-notes">Notes</label>
              <textarea id="ri-notes" name="message" className="ilm-input" rows={3} maxLength={800} placeholder="Questions, your student's grade, or anything we should know" style={{ resize: 'vertical' }} />
            </div>

            {/* honeypot — bots fill hidden fields; humans never see it */}
            <input type="text" name="ile_trap" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />

            <button type="submit" className="ile-btn ile-btn--primary" disabled={busy} aria-busy={busy}>
              {busy ? 'Sending…' : 'Request Information'}
            </button>
            {err && <p className="ilm-form-error" role="alert">{err}</p>}
            {consult}
            <p className="ilm-form-note">We respect your privacy. Your information is never shared or sold.</p>
          </form>
        </div>
      </dialog>
    </>
  )
}
