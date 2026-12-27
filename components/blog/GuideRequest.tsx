'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { logFormError } from '@/lib/forms/logger'
import { PARENT_GUIDE } from '@/lib/forms/guide'

// Blog posts' "Download the Parent Guide" CTAs (`<div data-cta="guide">` in the
// post HTML) open this Request Information form in a modal instead of going to
// /contact/. It POSTs to /api/lead (logged, then forwarded to HubSpot), which
// also emails the PDF when asked; on success the parent can download it here.
// Without JS the CTA link still goes to /contact/.
export default function GuideRequest() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<{ firstName: string; emailed?: boolean } | null>(null)

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('[data-cta="guide"] a')
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      dialog.current?.showModal()
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  const close = () => dialog.current?.close()

  const download = (
    <a className="ile-btn ile-btn--primary" href={PARENT_GUIDE.path} download={PARENT_GUIDE.filename} target="_blank" rel="noopener">
      Download the Parent Guide (PDF)
    </a>
  )

  return (
    <dialog
      ref={dialog}
      className="ilm-ri-dialog"
      aria-labelledby="gr-title"
      // Click on the backdrop (the dialog element itself, outside the form card) closes it.
      onClick={(e) => { if (e.target === e.currentTarget) close() }}
    >
      <div className="ilm-form">
        <button type="button" className="ilm-ri-close" aria-label="Close" onClick={close}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>

        {done ? (
          <div className="ilm-form-success">
            <span className="chk">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
            </span>
            <h3 id="gr-title">Thanks{done.firstName ? `, ${done.firstName}` : ''}!</h3>
            <p>
              {done.emailed === true && <>We&apos;ve e-mailed you a copy of the {PARENT_GUIDE.title}. </>}
              {done.emailed === false && <>We couldn&apos;t e-mail it just now, so please download your copy here. </>}
              Your guide is ready to download.
            </p>
            <p className="ilm-gr-download">{download}</p>
          </div>
        ) : (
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
              studentGrade: String(fd.get('grade') ?? ''),
              company:   String(fd.get('ile_trap') ?? ''),
              emailGuide: fd.get('emailGuide') === 'on',
              source:    PARENT_GUIDE.source,
            }
            try {
              const res = await fetch('/api/lead/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
              if (!res.ok) throw new Error(`HTTP ${res.status}`)
              const data = (await res.json().catch(() => ({}))) as { emailed?: boolean }
              setDone({ firstName: payload.firstName.trim(), emailed: payload.emailGuide ? data.emailed : undefined })
            } catch (e) {
              logFormError(PARENT_GUIDE.source, e, undefined, payload)
              setErr("Sorry, we couldn't send that just now. Please e-mail info@irishlifeexperience.com or try again.")
            } finally {
              setBusy(false)
            }
          }}>
            <Image className="ilm-ri-logo" src="/images/ile-logo.png" alt="Irish Life Experience" width={1040} height={436} />
            <h3 id="gr-title">Get the 2027 Parent Guide</h3>
            <p className="ilm-form-sub">Tell us who you are and the guide is yours: Dates, pricing, a sample day, and the full safety protocols.</p>

            <div className="ilm-form-row">
              <div className="ilm-field">
                <label htmlFor="gr-first">First Name <span className="req">*</span></label>
                <input id="gr-first" name="firstName" className="ilm-input" required autoComplete="given-name" />
              </div>
              <div className="ilm-field">
                <label htmlFor="gr-last">Last Name <span className="req">*</span></label>
                <input id="gr-last" name="lastName" className="ilm-input" required autoComplete="family-name" />
              </div>
            </div>
            <div className="ilm-field">
              <label htmlFor="gr-email">E-mail <span className="req">*</span></label>
              <input id="gr-email" name="email" type="email" className="ilm-input" required autoComplete="email" />
            </div>
            <div className="ilm-form-row">
              <div className="ilm-field">
                <label htmlFor="gr-phone">Phone <span className="req">*</span></label>
                <input id="gr-phone" name="phone" type="tel" className="ilm-input" required autoComplete="tel" />
              </div>
              <div className="ilm-field">
                <label htmlFor="gr-grade">Student Grade</label>
                <select id="gr-grade" name="grade" className="ilm-input" defaultValue="">
                  <option value="">Select…</option>
                  <option>8th</option>
                  <option>9th</option>
                  <option>10th</option>
                  <option>11th</option>
                  <option>12th</option>
                </select>
              </div>
            </div>
            <label className="ilm-gr-check">
              <input type="checkbox" name="emailGuide" defaultChecked />
              <span>Also e-mail me a copy of the guide</span>
            </label>

            {/* honeypot — bots fill hidden fields; humans never see it */}
            <input type="text" name="ile_trap" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />

            <button type="submit" className="ile-btn ile-btn--primary" disabled={busy} aria-busy={busy}>
              {busy ? 'Sending…' : 'Get the Parent Guide'}
            </button>
            {err && <p className="ilm-form-error" role="alert">{err}</p>}
            <p className="ilm-form-note">We respect your privacy. Your information is never shared or sold.</p>
          </form>
        )}
      </div>
    </dialog>
  )
}
