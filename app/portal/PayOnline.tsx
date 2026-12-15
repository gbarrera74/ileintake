'use client'

import { useActionState, useRef, useState } from 'react'
import { reportCheckMailed, type CheckNoticeState } from '@/lib/portal/actions'

// "Make a payment" on the family dashboard. Step 1: how much. Step 2: how to pay
// (credit/debit card with a 3% fee; Klarna, Affirm or U.S. bank account with no fee;
// or a check by mail). Online methods open Stripe's embedded checkout form
// (configured in Checkout Studio) right here, offering only the method chosen.
// Stripe.js must load from js.stripe.com (PCI), never bundled.

type StripeFactory = (key: string, opts: { betas: string[] }) => {
  initCheckoutFormSdk: (o: { clientSecret: Promise<string>; appearance: object }) => {
    createForm: (o: { layout: string }) => { mount: (sel: string) => void; on: (ev: string, fn: (e: unknown) => void) => void }
    loadActions: () => Promise<{ type: string; actions: { confirm: (o: { formConfirmEvent: unknown }) => Promise<unknown> } }>
  }
}

const appearance = {
  theme: 'stripe',
  labels: 'auto',
  inputs: 'spaced',
  variables: {
    borderRadius: '4px',
    colorBackground: '#ffffff',
    colorDanger: '#df1b41',
    colorPrimary: '#0570de',
    colorSuccess: '#00c853',
    colorText: '#30313d',
    fontFamily: 'default',
    fontSizeBase: '16px',
    spacingUnit: '4px',
  },
}

function loadStripeJs(): Promise<StripeFactory> {
  const w = window as unknown as { Stripe?: StripeFactory }
  if (w.Stripe) return Promise.resolve(w.Stripe)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://js.stripe.com/dahlia/stripe.js'
    s.onload = () => (w.Stripe ? resolve(w.Stripe) : reject(new Error('Stripe.js did not load')))
    s.onerror = () => reject(new Error('Stripe.js did not load'))
    document.head.appendChild(s)
  })
}

const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0 })
const cardFee = (c: number) => Math.round(c * 0.03) // keep in step with CARD_FEE_RATE in lib/portal/stripe.ts
const MIN_OTHER = 5000 // $50; keep in step with app/portal/pay/session/route.ts

type Method = 'card' | 'klarna' | 'affirm' | 'us_bank_account' | 'check'

const METHODS: { value: Method; title: string; note: string; fee: boolean; online: boolean }[] = [
  { value: 'card', title: 'Credit or debit card', note: 'Visa, Mastercard, Amex, Discover, Apple Pay or Google Pay. Adds a 3% card processing fee.', fee: true, online: true },
  { value: 'klarna', title: 'Klarna', note: 'Pay now or over time with Klarna. No fee from ILE.', fee: false, online: true },
  { value: 'affirm', title: 'Affirm', note: 'Monthly payments with Affirm. No fee from ILE.', fee: false, online: true },
  { value: 'us_bank_account', title: 'U.S. bank account (ACH)', note: 'Pay straight from your checking or savings account. No fee. Takes a few business days to clear.', fee: false, online: true },
  { value: 'check', title: 'Check by mail', note: 'No fee. Made payable to the Irish Life Experience.', fee: false, online: false },
]

export default function PayOnline({ enrollmentId, publishableKey, online, options, mailingAddress, finalDue }: {
  enrollmentId: string
  publishableKey: string
  online: boolean // Stripe is set up
  options: { value: 'next' | 'balance'; label: string; amount: number }[]
  mailingAddress?: string
  finalDue?: string // e.g. "June 1, 2027": when the whole balance must be paid
}) {
  const methods = online ? METHODS : METHODS.filter((x) => !x.online)
  const [amount, setAmount] = useState<'next' | 'balance' | 'other'>(options[0].value)
  const [otherText, setOtherText] = useState('')
  const max = Math.max(...options.map((o) => o.amount))
  const min = Math.min(MIN_OTHER, max)
  const otherCents = Math.round(parseFloat(otherText.replace(/[$,\s]/g, '')) * 100)
  const otherOk = Number.isFinite(otherCents) && otherCents >= min && otherCents <= max
  const [method, setMethod] = useState<Method>(methods[0].value)
  const [stage, setStage] = useState<'choose' | 'loading' | 'form'>('choose')
  const [error, setError] = useState('')
  const started = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const chosen = amount === 'other' ? { value: 'other' as const, label: 'Another amount', amount: otherOk ? otherCents : 0 } : options.find((o) => o.value === amount) ?? options[0]
  const ready = amount !== 'other' || otherOk
  const m = METHODS.find((x) => x.value === method)!
  const total = chosen.amount + (m.fee ? cardFee(chosen.amount) : 0)

  async function open() {
    if (started.current || !m.online || !ready) return
    started.current = true
    setStage('loading')
    setError('')
    try {
      const Stripe = await loadStripeJs()
      const stripe = Stripe(publishableKey, { betas: ['custom_checkout_payment_form_1'] })
      const clientSecret = fetch('/portal/pay/session/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollmentId, amount, method, otherCents: amount === 'other' ? otherCents : undefined }),
      }).then(async (r) => {
        const json = await r.json()
        if (!r.ok || !json.client_secret) throw new Error(json.error || 'Payment is unavailable right now')
        return json.client_secret as string
      })
      const checkout = stripe.initCheckoutFormSdk({ clientSecret, appearance })
      await clientSecret
      const form = checkout.createForm({ layout: 'expanded' })
      form.mount('#checkout-form')
      setStage('form')
      const loadActionsResult = await checkout.loadActions()
      if (loadActionsResult.type === 'success') {
        form.on('confirm', async (event) => {
          try {
            await loadActionsResult.actions.confirm({ formConfirmEvent: event })
          } catch (err) {
            console.error('Payment confirmation error:', err)
          }
        })
      }
    } catch (err) {
      started.current = false
      setStage('choose')
      setError(`${(err as Error).message}. Please try again, or call 855-IRISH-LIFE.`)
    }
  }

  return (
    <div className="ilpo-paynow">
      {stage === 'form' && (
        <div className="ilpo-paynow-summary">
          <span>Paying {usd(chosen.amount)} by {m.title.toLowerCase()}{m.fee ? ` + ${usd(cardFee(chosen.amount))} card fee` : ''}</span>
          <strong>Total {usd(total)}</strong>
        </div>
      )}
      {/* Always in the page (hidden until ready) so Stripe can mount into it. */}
      <div id="checkout-form" hidden={stage !== 'form'} />
      {stage === 'form' && <p className="ilpo-small">Secure payment by Stripe. Payment details go straight to Stripe and are never stored by ILE. <button type="button" className="ilpo-linkbtn" onClick={() => window.location.reload()}>Choose a different way to pay</button></p>}

      {stage !== 'form' && <>
        <fieldset className="ilpo-paystep">
          <legend><span className="ilpo-stepnum">1</span> How much would you like to pay?</legend>
          <div className="ilpo-choices">
            {options.map((o) => (
              <label key={o.value} className={`ilpo-choice${amount === o.value ? ' is-on' : ''}`}>
                <input type="radio" name="amount" value={o.value} checked={amount === o.value} onChange={() => setAmount(o.value)} />
                <span className="ilpo-choice-title">{o.label}</span>
                <strong className="ilpo-choice-amt">{usd(o.amount)}</strong>
              </label>
            ))}
            <label className={`ilpo-choice${amount === 'other' ? ' is-on' : ''}`}>
              <input type="radio" name="amount" value="other" checked={amount === 'other'} onChange={() => setAmount('other')} />
              <span className="ilpo-choice-title">Another amount</span>
              <span className="ilpo-choice-note ilpo-other-wrap">
                <span className="ilpo-other">
                  <span aria-hidden="true">$</span>
                  <input className="ilm-input" inputMode="decimal" aria-label="Amount to pay, in dollars" placeholder={(min / 100).toFixed(0)} value={otherText}
                    onFocus={() => setAmount('other')} onChange={(ev) => { setAmount('other'); setOtherText(ev.target.value) }} />
                </span>
                {amount === 'other' && otherText && !otherOk && <span className="ilpo-other-err" role="alert">Enter an amount between {usd(min)} and {usd(max)}.</span>}
              </span>
            </label>
          </div>
          <p className="ilpo-small" style={{ margin: '8px 0 0' }}>You can pay any amount at any time{finalDue ? <>, as long as the full balance is paid by <strong>{finalDue}</strong></> : null}.</p>
        </fieldset>

        <fieldset className="ilpo-paystep">
          <legend><span className="ilpo-stepnum">2</span> How would you like to pay?</legend>
          <div className="ilpo-choices">
            {methods.map((x) => (
              <label key={x.value} className={`ilpo-choice${method === x.value ? ' is-on' : ''}`}>
                <input type="radio" name="method" value={x.value} checked={method === x.value} onChange={() => setMethod(x.value)} />
                <span className="ilpo-choice-title">{x.title}</span>
                <strong className="ilpo-choice-amt">{usd(chosen.amount + (x.fee ? cardFee(chosen.amount) : 0))}</strong>
                <span className="ilpo-choice-note">{x.note}{x.fee ? ` (${usd(chosen.amount)} + ${usd(cardFee(chosen.amount))})` : ''}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {m.online ? (
          <>
            <button type="button" className="ile-btn ile-btn--primary" onClick={open} disabled={stage === 'loading' || !ready} aria-busy={stage === 'loading'}>
              {stage === 'loading' ? 'Opening secure payment…' : ready ? `Continue to payment: ${usd(total)}` : 'Enter an amount to continue'}
            </button>
            <p className="ilpo-small" style={{ margin: 0 }}>Only the payment itself ({usd(chosen.amount)}) counts toward your balance.</p>
          </>
        ) : (
          <div className="ilpo-mailto">
            <strong>Mail a check{ready ? ` for ${usd(chosen.amount)}` : ''}</strong>, payable to the <strong>Irish Life Experience</strong>, to:
            {mailingAddress ? <address>{mailingAddress}</address> : <p>Call 855-IRISH-LIFE or email info@irishlifeexperience.com for our mailing address.</p>}
            <p className="ilpo-small">Please write the student&apos;s name on the memo line. It shows here once the office records it.</p>
            <button type="button" className="ile-btn ile-btn--primary ile-btn--sm" onClick={() => dialog.current?.showModal()}>I&apos;ve mailed my check</button>
          </div>
        )}
        {error && <p className="ilm-form-error" role="alert">{error}</p>}
      </>}

      <dialog ref={dialog} className="ilpo-dialog" aria-labelledby="check-mailed-title">
        <CheckMailedForm enrollmentId={enrollmentId} amount={ready ? chosen.amount : 0} onClose={() => dialog.current?.close()} />
      </dialog>
    </div>
  )
}

function CheckMailedForm({ enrollmentId, amount, onClose }: { enrollmentId: string; amount: number; onClose: () => void }) {
  const [state, action, pending] = useActionState<CheckNoticeState, FormData>(reportCheckMailed, { status: 'idle' })
  const today = new Date()
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  if (state.status === 'done') {
    return (
      <div className="ilpo-dialog-body">
        <h2 id="check-mailed-title">Thank you!</h2>
        <p>{state.message}</p>
        <button type="button" className="ile-btn ile-btn--primary" onClick={() => { onClose(); window.location.reload() }}>Done</button>
      </div>
    )
  }
  return (
    <form action={action} className="ilpo-dialog-body ilpo-form">
      <h2 id="check-mailed-title">Let us know your check is on the way</h2>
      <p className="ilpo-small" style={{ marginTop: 0 }}>So the office knows when to expect it. We&apos;ll mark it paid as soon as it arrives.</p>
      <input type="hidden" name="id" value={enrollmentId} />
      <div className="ilpo-form-grid">
        <label>Amount of the check ($)<input name="amount" className="ilm-input" inputMode="decimal" required defaultValue={(amount / 100).toFixed(2)} /></label>
        <label>Date you mailed it<input name="mailedOn" type="date" className="ilm-input" required defaultValue={iso} max={iso} /></label>
        <label>Check number (optional)<input name="checkNumber" className="ilm-input" maxLength={30} /></label>
        <label>Note (optional)<input name="note" className="ilm-input" maxLength={300} placeholder="e.g. Covers the second payment" /></label>
      </div>
      {state.status === 'error' && <p className="ilm-form-error" role="alert">{state.message}</p>}
      <div className="ilad-head-actions">
        <button type="submit" className="ile-btn ile-btn--primary" disabled={pending} aria-busy={pending}>{pending ? 'Sending…' : 'Send to the ILE office'}</button>
        <button type="button" className="ile-btn ile-btn--ghost" onClick={onClose}>Cancel</button>
      </div>
    </form>
  )
}
