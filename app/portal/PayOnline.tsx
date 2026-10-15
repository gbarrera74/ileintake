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

export default function PayOnline({ enrollmentId, publishableKey, options }: {
  enrollmentId: string
  publishableKey: string
  options: { value: 'next' | 'balance'; label: string }[]
}) {
  const [amount, setAmount] = useState(options[0].value)
  const [stage, setStage] = useState<'choose' | 'loading' | 'form'>('choose')
  const [error, setError] = useState('')
  const started = useRef(false)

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
        body: JSON.stringify({ enrollmentId, amount }),
      }).then(async (r) => {
        const json = await r.json()
        if (!r.ok || !json.client_secret) throw new Error(json.error || 'Payment is unavailable right now')
        return json.client_secret as string
      })
      const checkout = stripe.initCheckoutFormSdk({ clientSecret, appearance })
      await clientSecret
      setStage('form')
      // Let React render the container before mounting into it.
      await new Promise((r) => requestAnimationFrame(r))
      const form = checkout.createForm({ layout: 'expanded' })
      form.mount('#checkout-form')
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

  if (stage === 'form') {
    return (
      <div className="ilpo-payform">
        <p className="ilpo-small" style={{ marginTop: 0 }}>Secure card payment by Stripe. Card details go straight to Stripe and are never stored by ILE.</p>
        <div id="checkout-form" />
      </div>
    )
  }

  return (
    <div className="ilpo-payform">
      <fieldset>
        <legend>Pay online by card</legend>
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name="amount" value={o.value} checked={amount === o.value} onChange={() => setAmount(o.value)} /> {o.label}
          </label>
        ))}
      </fieldset>
      <p className="ilpo-small" style={{ margin: '0 0 10px' }}>A 3% card processing fee is added to card payments. Only the payment itself counts toward your balance. Paying by check has no fee.</p>
      <button type="button" className="ile-btn ile-btn--primary" onClick={open} disabled={stage === 'loading'} aria-busy={stage === 'loading'}>
        {stage === 'loading' ? 'Opening secure payment…' : 'Pay securely with Stripe'}
      </button>
      {error && <p className="ilm-form-error" role="alert">{error}</p>}
    </div>
  )
}
