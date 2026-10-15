'use client'

import { useRef, useState } from 'react'

// Stripe's embedded checkout form (configured in Checkout Studio). The family picks
// an amount, the server creates a Checkout Session, and the card form opens right
// here on the dashboard. Stripe.js must load from js.stripe.com (PCI), never bundled.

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
const fee = (c: number) => Math.round(c * 0.03) // keep in step with CARD_FEE_RATE in lib/portal/stripe.ts

export default function PayOnline({ enrollmentId, publishableKey, options }: {
  enrollmentId: string
  publishableKey: string
  options: { value: 'next' | 'balance'; label: string; amount: number }[]
}) {
  const [amount, setAmount] = useState(options[0].value)
  const [method, setMethod] = useState<'card' | 'other'>('card')
  const [stage, setStage] = useState<'choose' | 'loading' | 'form'>('choose')
  const [error, setError] = useState('')
  const started = useRef(false)
  const chosen = options.find((o) => o.value === amount) ?? options[0]

  async function open() {
    if (started.current) return
    started.current = true
    setStage('loading')
    setError('')
    try {
      const Stripe = await loadStripeJs()
      const stripe = Stripe(publishableKey, { betas: ['custom_checkout_payment_form_1'] })
      const clientSecret = fetch('/portal/pay/session/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enrollmentId, amount, method }),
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

  // The form's container is always in the page (hidden until the form is ready), so Stripe can mount into it.
  return (
    <div className="ilpo-payform">
      {stage === 'form' && <p className="ilpo-small" style={{ marginTop: 0 }}>Secure card payment by Stripe. Card details go straight to Stripe and are never stored by ILE.</p>}
      <div id="checkout-form" hidden={stage !== 'form'} />
      {stage !== 'form' && <>
      <fieldset>
        <legend>Pay online</legend>
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name="amount" value={o.value} checked={amount === o.value} onChange={() => setAmount(o.value)} /> {o.label}: {usd(o.amount)}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>How would you like to pay?</legend>
        <label>
          <input type="radio" name="method" value="card" checked={method === 'card'} onChange={() => setMethod('card')} /> Credit or debit card, Apple Pay or Google Pay
          <span className="ilpo-small">Adds a 3% card processing fee: {usd(chosen.amount)} + {usd(fee(chosen.amount))} = {usd(chosen.amount + fee(chosen.amount))}</span>
        </label>
        <label>
          <input type="radio" name="method" value="other" checked={method === 'other'} onChange={() => setMethod('other')} /> Bank account (ACH), Klarna or Affirm
          <span className="ilpo-small">No fee: {usd(chosen.amount)}. Bank transfers take a few business days to clear.</span>
        </label>
      </fieldset>
      <p className="ilpo-small" style={{ margin: '0 0 10px' }}>Only the payment itself counts toward your balance. Paying by check has no fee.</p>
      <button type="button" className="ile-btn ile-btn--primary" onClick={open} disabled={stage === 'loading'} aria-busy={stage === 'loading'}>
        {stage === 'loading' ? 'Opening secure payment…' : 'Pay securely with Stripe'}
      </button>
      {error && <p className="ilm-form-error" role="alert">{error}</p>}
      </>}
    </div>
  )
}
