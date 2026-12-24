'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { SECTIONS, FIELDS, type Field } from '@/lib/forms/application'
import { logFormError } from '@/lib/forms/logger'
import { APPLY_NAME_KEY } from '@/components/ThankYouGreeting'

// On the live site, POSTs to the Staff dashboard's /api/apply at
// portal.irishlifeexperience.com (a separate app), which saves the application to
// its Applications tab, emails the Team a link to review it and sends the contact
// details to HubSpot. If the dashboard can't be reached, it falls back to this
// site's /api/apply, which emails the full application instead. Local and test
// sites post to their own /api/apply. Field definitions live in lib/forms/application.ts.
//
// Shown one step at a time: each step unfolds once the one before it is valid,
// finished steps fold up into a one-line summary with an Edit link. Every step
// stays mounted (folded steps are `inert`) so the whole form posts at the end.
//
// Progress auto-saves to localStorage on this device only (never the server),
// so a family can close the tab and finish later. The draft expires after
// DRAFT_DAYS, can be cleared from the form, and is deleted on submit.
const PORTAL_APPLY_URL = 'https://portal.irishlifeexperience.com/api/apply/'
const LIVE_HOSTS = new Set(['irishlifeexperience.com', 'www.irishlifeexperience.com'])

const postJson = (url: string, body: string) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, credentials: 'include' })

/** Dashboard first; this site's emailer when the dashboard is unreachable or says it saved nothing (5xx). */
async function submitApplication(body: string): Promise<Response> {
  if (!LIVE_HOSTS.has(window.location.hostname)) return postJson('/api/apply/', body)
  try {
    const res = await postJson(PORTAL_APPLY_URL, body)
    if (res.status < 500) return res
    logFormError('apply', new Error(`portal HTTP ${res.status}, using email fallback`))
  } catch (e) {
    logFormError('apply', new Error(`portal unreachable (${(e as Error).message}), using email fallback`))
  }
  return postJson('/api/apply/', body)
}

const DRAFT_KEY = 'ile-apply-draft-v1'
const DRAFT_DAYS = 30

type Draft = { savedAt: number; step: number; done: boolean[]; values: Record<string, string | string[]> }

function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null
    if (!d || Date.now() - d.savedAt > DRAFT_DAYS * 86_400_000 || d.done?.length !== SECTIONS.length) {
      localStorage.removeItem(DRAFT_KEY)
      return null
    }
    return d
  } catch { return null }
}
function clearDraft() { try { localStorage.removeItem(DRAFT_KEY) } catch { /* storage blocked */ } }

export default function ApplicationForm() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [done, setDone] = useState<boolean[]>(() => SECTIONS.map(() => false))
  const [summaries, setSummaries] = useState<string[]>(() => SECTIONS.map(() => ''))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [restoredAt, setRestoredAt] = useState<number | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const sectionRefs = useRef<(HTMLFieldSetElement | null)[]>([])

  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const restored = useRef(false)

  const saveDraft = useCallback(() => {
    const form = formRef.current
    if (!form || !restored.current) return
    const fd = new FormData(form)
    const values: Draft['values'] = {}
    let any = false
    for (const f of FIELDS) {
      const v = f.type === 'checkbox' ? fd.getAll(f.name).map(String) : String(fd.get(f.name) ?? '')
      if (v.length) { values[f.name] = v; any = true }
    }
    if (!any) return
    const now = Date.now()
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ savedAt: now, step, done, values } satisfies Draft))
      setSavedAt(now)
    } catch { /* private mode or storage full: the form still works, just without resume */ }
  }, [step, done])

  // Bring back a saved draft once, after the fields exist in the DOM.
  useEffect(() => {
    const d = readDraft()
    const form = formRef.current
    if (d && form) {
      for (const [name, v] of Object.entries(d.values)) {
        const els = form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`[name="${name}"]`)
        els.forEach((el) => {
          if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
            el.checked = Array.isArray(v) ? v.includes(el.value) : v === el.value
          } else {
            el.value = Array.isArray(v) ? v.join(', ') : v
          }
        })
      }
      // Only trust "done" for steps that still pass validation.
      const ok = d.done.map((x, i) => x && checkStep(i, false))
      const at = Math.min(Math.max(0, d.step), SECTIONS.length - 1)
      setDone(ok)
      setSummaries(ok.map((x, i) => (x ? summarize(i) : '')))
      setStep(at)
      setRestoredAt(d.savedAt)
      setSavedAt(d.savedAt)
    }
    restored.current = true
  }, [])

  // Save whenever the step changes; typing saves through onChange below.
  useEffect(() => {
    const t = setTimeout(saveDraft, 0)
    return () => clearTimeout(t)
  }, [saveDraft])

  function onChange() {
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(saveDraft, 500)
  }

  function startOver() {
    if (!window.confirm('Clear everything you’ve entered and start a new application?')) return
    clearDraft()
    formRef.current?.reset()
    setDone(SECTIONS.map(() => false))
    setSummaries(SECTIONS.map(() => ''))
    setRestoredAt(null)
    setSavedAt(null)
    setErr(null)
    setStep(0)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const last = SECTIONS.length - 1
  const doneCount = done.filter(Boolean).length
  const minutesLeft = SECTIONS.reduce((n, s, i) => (done[i] ? n : n + s.minutes), 0)

  /** Field-level check for one step. Reports the first problem when `report` is set. */
  function checkStep(i: number, report: boolean): boolean {
    const el = sectionRefs.current[i]
    if (!el) return false
    for (const f of SECTIONS[i].fields) {
      if (f.type === 'radio' && f.required && !el.querySelector(`input[name="${f.name}"]:checked`)) {
        if (report) {
          setErr(`Please answer “${f.label}”.`)
          el.querySelector<HTMLInputElement>(`input[name="${f.name}"]`)?.focus()
        }
        return false
      }
      const input = el.querySelector<HTMLInputElement>(`[name="${f.name}"]:not([type=radio]):not([type=checkbox])`)
      if (input && !input.checkValidity()) {
        if (report) { setErr(null); input.reportValidity() }
        return false
      }
    }
    return true
  }

  function summarize(i: number): string {
    const fd = new FormData(formRef.current!)
    const v = (n: string) => String(fd.get(n) ?? '').trim()
    switch (i) {
      case 0: return [`${v('firstName')} ${v('lastName')}`, `Grade ${v('currentGrade')}`, v('school')].join(' · ')
      case 1: return [v('email'), `${v('city')}, ${v('state')}`].join(' · ')
      case 2: return [`${v('guardian1FirstName')} ${v('guardian1LastName')}`, v('guardian2FirstName') && `${v('guardian2FirstName')} ${v('guardian2LastName')}`].filter(Boolean).join(' & ')
      default: {
        const answered = SECTIONS[i].fields.filter((f) => f.type === 'textarea' && v(f.name)).length
        return answered ? `${answered} ${answered === 1 ? 'answer' : 'answers'} saved` : 'Saved'
      }
    }
  }

  /** Fold the current step (if valid) and open step `to`. */
  function goTo(to: number) {
    const valid = checkStep(step, false)
    setDone((d) => d.map((x, i) => (i === step ? valid : x)))
    if (valid) setSummaries((s) => s.map((x, i) => (i === step ? summarize(step) : x)))
    setErr(null)
    setStep(to)
    requestAnimationFrame(() => {
      const el = sectionRefs.current[to]
      if (!el) return
      // Wait for the unfold so the scroll lands on the step header.
      setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        el.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea')?.focus({ preventScroll: true })
      }, 320)
    })
  }

  function next() {
    if (!checkStep(step, true)) return
    // Resume at the first unfinished step, so "Continue" after an Edit returns
    // the family to where they left off.
    const firstOpen = done.findIndex((d, i) => !d && i !== step)
    goTo(firstOpen === -1 ? last : firstOpen)
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    // Enter in a field on an earlier step means "Continue", not "Submit".
    if (step !== last) { next(); return }
    if (!checkStep(step, true)) return
    const incomplete = SECTIONS.findIndex((_, i) => !checkStep(i, false))
    if (incomplete !== -1) {
      goTo(incomplete)
      setTimeout(() => checkStep(incomplete, true), 360)
      return
    }
    setBusy(true); setErr(null)
    const fd = new FormData(e.currentTarget)
    const payload: Record<string, string | string[]> = { company: String(fd.get('ile_trap') ?? '') }
    for (const field of FIELDS) {
      payload[field.name] = field.type === 'checkbox' ? fd.getAll(field.name).map(String) : String(fd.get(field.name) ?? '')
    }
    try {
      const res = await submitApplication(JSON.stringify(payload))
      const data = (await res.json().catch(() => ({}))) as { error?: string; invalid?: string[] }
      if (!res.ok) {
        if (data.invalid?.length) {
          const name = data.invalid[0]
          const first = FIELDS.find((x) => x.name === name)
          const at = SECTIONS.findIndex((s) => s.fields.some((f) => f.name === name))
          if (at !== -1 && at !== step) goTo(at)
          setTimeout(() => formRef.current?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus(), 360)
          throw Object.assign(new Error(`invalid: ${data.invalid.join(',')}`), { userMessage: `Please check “${first?.label ?? name}”.` })
        }
        throw Object.assign(new Error(`HTTP ${res.status}`), { userMessage: data.error })
      }
      clearTimeout(saveTimer.current)
      clearDraft()
      try { sessionStorage.setItem(APPLY_NAME_KEY, String(payload.firstName).trim()) } catch { /* private mode */ }
      router.push('/apply/thank-you/')
    } catch (e) {
      // Report the failure without the applicant's details.
      logFormError('apply', e)
      setErr((e as { userMessage?: string }).userMessage ?? 'Sorry — we couldn’t submit your application just now. Please try again, or email info@irishlifeexperience.com.')
      setBusy(false)
    }
  }

  return (
    <form ref={formRef} className="ilm-form ilf-form ilf-stepper" onSubmit={onSubmit} onChange={onChange} noValidate>
      <h3>ILE Application</h3>
      <p className="ilm-form-sub">Six short steps, about 20 minutes in all. Fields marked <span className="req">*</span> are required.</p>

      {restoredAt && (
        <div className="ilf-resume" role="status">
          <span><strong>Welcome back!</strong> We saved your answers from {formatWhen(restoredAt)}. Pick up right where you left off.</span>
          <button type="button" onClick={startOver}>Start Over</button>
        </div>
      )}

      <div className="ilf-progress" aria-live="polite">
        <div className="ilf-progress-meta">
          <span><strong>Step {step + 1}</strong> of {SECTIONS.length}</span>
          <span>{minutesLeft > 0 ? `About ${minutesLeft} min left` : 'Ready to submit'}</span>
        </div>
        <div className="ilf-progress-track" role="progressbar" aria-label="Application progress" aria-valuemin={0} aria-valuemax={SECTIONS.length} aria-valuenow={doneCount}>
          <span style={{ width: `${(doneCount / SECTIONS.length) * 100}%` }} />
        </div>
      </div>

      {SECTIONS.map((s, i) => {
        const open = i === step
        const state = open ? 'is-open' : done[i] ? 'is-done' : 'is-locked'
        return (
          <fieldset key={s.title} ref={(el) => { sectionRefs.current[i] = el }} className={`ilf-section ilf-card ${state}`} aria-current={open ? 'step' : undefined}>
            <legend className="ilf-sr">{`Step ${i + 1}: ${s.title}`}</legend>
            <div className="ilf-card-head">
              <span className="ilf-step" aria-hidden="true">
                {done[i] && !open
                  ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                  : i + 1}
              </span>
              <div className="ilf-card-title">
                <span className="ilf-card-name" aria-hidden="true">{s.title}</span>
                <span className="ilf-card-meta">
                  {open ? s.intro ?? `About ${s.minutes} min` : done[i] ? summaries[i] : `About ${s.minutes} min`}
                </span>
              </div>
              {done[i] && !open && (
                <button type="button" className="ilf-edit" onClick={() => goTo(i)} aria-label={`Edit ${s.title}`}>Edit</button>
              )}
            </div>
            <div className="ilf-card-body" inert={!open}>
              <div className="ilf-card-inner">
                <div className="ilf-grid">
                  {s.fields.map((f) => <FieldInput key={f.name} f={f} />)}
                </div>
                <div className="ilf-actions">
                  {i > 0 && <button type="button" className="ilf-back" onClick={() => goTo(i - 1)}>Back</button>}
                  {i < last ? (
                    <button type="button" className="ile-btn ile-btn--primary" onClick={next}>
                      Continue to {SECTIONS[i + 1].title}
                    </button>
                  ) : (
                    <button type="submit" className="ile-btn ile-btn--primary" disabled={busy} aria-busy={busy}>
                      {busy ? 'Submitting…' : 'Submit My Application'}
                    </button>
                  )}
                </div>
                {open && err && <p className="ilm-form-error" role="alert">{err}</p>}
              </div>
            </div>
          </fieldset>
        )
      })}

      {/* Spam trap. Its name must not look like a real field ("company", "url", "name"…): browser autofill fills those even when hidden, and the server silently drops anything with this filled in. */}
      <input type="text" name="ile_trap" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
      <p className="ilm-form-note ilf-save-note">
        {savedAt ? <>✓ Progress saved on this device. You can close this page and finish later.</> : <>Your progress saves automatically on this device, so you can finish later.</>}
        {' '}On a shared computer? <button type="button" onClick={startOver}>Clear My Answers</button>
      </p>
      <p className="ilm-form-note">Your application goes straight to the ILE Team. We respect your privacy — your information is never shared or sold.</p>
    </form>
  )
}

function formatWhen(t: number): string {
  const d = new Date(t)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? `earlier today at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
    : d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })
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
