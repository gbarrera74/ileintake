import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'
import { update, newId } from './store'

// Online card payments through Stripe Checkout's embedded form (configured in
// Checkout Studio), called over its REST API (no SDK). The form itself renders
// on the family dashboard; see app/portal/PayOnline.tsx.
//
// Server environment:
//   STRIPE_SECRET_KEY       sk_live_… (or sk_test_… while testing)
//   STRIPE_PUBLISHABLE_KEY  pk_live_… (or pk_test_…), handed to the browser for the form
//   STRIPE_WEBHOOK_SECRET   whsec_… for the endpoint /api/stripe/webhook/
//
// Without both keys the dashboard simply hides "Pay online".

const KEY = process.env.STRIPE_SECRET_KEY
export const publishableKey = () => process.env.STRIPE_PUBLISHABLE_KEY ?? ''
export const stripeEnabled = () => Boolean(KEY && publishableKey())

/** Card payments carry a 3% processing fee on top; only the payment itself counts toward the balance. */
export const CARD_FEE_RATE = 0.03
export const cardFee = (cents: number) => Math.round(cents * CARD_FEE_RATE)

// Required for the embedded checkout form (ui_mode "form").
const API_VERSION = '2026-03-25.dahlia; custom_checkout_payment_form_preview=v1'

async function stripe(path: string, init: { method?: string; form?: Record<string, string> } = {}) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: init.method ?? (init.form ? 'POST' : 'GET'),
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': API_VERSION },
    body: init.form ? new URLSearchParams(init.form) : undefined,
    signal: AbortSignal.timeout(15_000),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(`stripe ${res.status}: ${json?.error?.message ?? 'error'}`)
  return json
}

export async function createCheckout(opts: {
  enrollmentId: string
  studentName: string
  amountCents: number
  email: string
  origin: string
}): Promise<string> {
  const s = await stripe('checkout/sessions', {
    form: {
      // Checkout Studio settings
      ui_mode: 'form',
      billing_address_collection: 'auto',
      'phone_number_collection[enabled]': 'false',
      'automatic_tax[enabled]': 'false',
      submit_type: 'auto',
      'name_collection[individual][enabled]': 'true',
      'name_collection[individual][optional]': 'true',
      'name_collection[business][enabled]': 'true',
      'name_collection[business][optional]': 'true',
      integration_identifier: 'custom_embedded_web_0001',
      // One-time payment of the amount the family chose, linked to the student
      mode: 'payment',
      customer_email: opts.email,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(opts.amountCents),
      'line_items[0][price_data][product_data][name]': `Irish Life Experience — payment for ${opts.studentName}`,
      'line_items[1][quantity]': '1',
      'line_items[1][price_data][currency]': 'usd',
      'line_items[1][price_data][unit_amount]': String(cardFee(opts.amountCents)),
      'line_items[1][price_data][product_data][name]': `Card processing fee (${CARD_FEE_RATE * 100}%)`,
      'metadata[enrollmentId]': opts.enrollmentId,
      'metadata[baseAmount]': String(opts.amountCents),
      'metadata[fee]': String(cardFee(opts.amountCents)),
      'payment_intent_data[metadata][enrollmentId]': opts.enrollmentId,
      // The embedded form sends the family back here after paying; the page records the payment.
      return_url: `${opts.origin}/portal/?s=${opts.enrollmentId}&paid={CHECKOUT_SESSION_ID}`,
    },
  })
  return s.client_secret as string
}

/** Records a completed Checkout Session as a payment. Safe to call more than once. */
export async function recordCheckoutSession(sessionId: string): Promise<boolean> {
  const s = await stripe(`checkout/sessions/${encodeURIComponent(sessionId)}`)
  if (s.payment_status !== 'paid') return false
  const enrollmentId = s.metadata?.enrollmentId as string | undefined
  if (!enrollmentId) return false
  // Only the payment counts toward the balance; the card fee is kept alongside it.
  const total = s.amount_total as number
  const base = Number(s.metadata?.baseAmount) || total
  const fee = Math.max(0, total - base)
  return update((d) => {
    const e = d.enrollments.find((x) => x.id === enrollmentId)
    if (!e || e.payments.some((p) => p.stripeSessionId === s.id)) return false
    e.payments.push({
      id: newId(),
      date: new Date((s.created as number) * 1000).toISOString().slice(0, 10),
      amount: base,
      method: 'card',
      note: fee ? `Paid online (+ ${(fee / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} card fee)` : 'Paid online',
      fee: fee || undefined,
      stripeSessionId: s.id,
    })
    return true
  })
}

/** Verifies a Stripe-Signature header (v1 scheme, 5-minute tolerance). */
export function verifyWebhook(payload: string, header: string | null): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!secret || !header) return false
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=') as [string, string]))
  const t = Number(parts.t)
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false
  const want = Buffer.from(createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex'))
  return header.split(',').some((kv) => {
    const [k, v] = kv.split('=')
    if (k !== 'v1' || !v) return false
    const got = Buffer.from(v)
    return got.length === want.length && timingSafeEqual(got, want)
  })
}
