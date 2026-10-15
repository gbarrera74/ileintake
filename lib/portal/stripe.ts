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

/** Card payments (credit/debit, Apple Pay, Google Pay) carry a 3% processing fee on top; bank account (ACH),
 *  Klarna and Affirm don't. Only the payment itself counts toward the balance. */
export type PayMethod = 'card' | 'other'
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
  method: PayMethod
}): Promise<string> {
  const fee = opts.method === 'card' ? cardFee(opts.amountCents) : 0
  // The family picks before the form opens: the card form offers only cards (with the fee); the
  // no-fee form offers only bank account (ACH), Klarna and Affirm, so a card can't skip the fee.
  // Each of these must be turned on in Stripe → Settings → Payment methods.
  const methods: Record<string, string> = opts.method === 'card'
    ? { 'payment_method_types[0]': 'card' }
    : { 'payment_method_types[0]': 'us_bank_account', 'payment_method_types[1]': 'klarna', 'payment_method_types[2]': 'affirm' }
  const feeLine: Record<string, string> = fee ? {
    'line_items[1][quantity]': '1',
    'line_items[1][price_data][currency]': 'usd',
    'line_items[1][price_data][unit_amount]': String(fee),
    'line_items[1][price_data][product_data][name]': `Card processing fee (${CARD_FEE_RATE * 100}%)`,
  } : {}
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
      ...feeLine,
      ...methods,
      'metadata[enrollmentId]': opts.enrollmentId,
      'metadata[baseAmount]': String(opts.amountCents),
      'metadata[fee]': String(fee),
      'payment_intent_data[metadata][enrollmentId]': opts.enrollmentId,
      // The embedded form sends the family back here after paying; the page records the payment.
      return_url: `${opts.origin}/portal/?s=${opts.enrollmentId}&paid={CHECKOUT_SESSION_ID}`,
    },
  })
  return s.client_secret as string
}

const METHOD_NOTE: Record<string, string> = { us_bank_account: 'bank account', klarna: 'Klarna', affirm: 'Affirm', card: 'card' }

/**
 * Records a completed Checkout Session as a payment. Safe to call more than once.
 * Bank (ACH) payments take a few business days: until Stripe reports them paid this
 * returns 'processing', and the webhook records them when they clear.
 */
export async function recordCheckoutSession(sessionId: string): Promise<'recorded' | 'processing' | 'none'> {
  const s = await stripe(`checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=payment_intent.payment_method`)
  const enrollmentId = s.metadata?.enrollmentId as string | undefined
  if (!enrollmentId) return 'none'
  if (s.payment_status !== 'paid') return s.status === 'complete' ? 'processing' : 'none'
  // Only the payment counts toward the balance; the card fee is kept alongside it.
  const total = s.amount_total as number
  const base = Number(s.metadata?.baseAmount) || total
  const fee = Math.max(0, total - base)
  const type = (s.payment_intent?.payment_method?.type as string | undefined) ?? 'card'
  const via = METHOD_NOTE[type] ?? type.replace(/_/g, ' ')
  const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
  await update((d) => {
    const e = d.enrollments.find((x) => x.id === enrollmentId)
    if (!e || e.payments.some((p) => p.stripeSessionId === s.id)) return false
    e.payments.push({
      id: newId(),
      date: new Date((s.created as number) * 1000).toISOString().slice(0, 10),
      amount: base,
      method: type === 'card' ? 'card' : type === 'us_bank_account' ? 'transfer' : 'other',
      note: `Paid online (${via})${fee ? ` + ${usd(fee)} card fee` : ''}`,
      fee: fee || undefined,
      stripeSessionId: s.id,
    })
    return true
  })
  return 'recorded'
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
