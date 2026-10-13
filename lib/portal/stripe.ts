import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'
import { update, newId } from './store'

// Online card payments through Stripe Checkout, called over its REST API (no SDK).
//
// Server environment:
//   STRIPE_SECRET_KEY      sk_live_… (or sk_test_… while testing)
//   STRIPE_WEBHOOK_SECRET  whsec_… for the endpoint /api/stripe/webhook/
//
// Without STRIPE_SECRET_KEY the dashboard simply hides "Pay online".

const KEY = process.env.STRIPE_SECRET_KEY
export const stripeEnabled = () => Boolean(KEY)

async function stripe(path: string, init: { method?: string; form?: Record<string, string> } = {}) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: init.method ?? (init.form ? 'POST' : 'GET'),
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/x-www-form-urlencoded' },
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
      mode: 'payment',
      customer_email: opts.email,
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(opts.amountCents),
      'line_items[0][price_data][product_data][name]': `Irish Life Experience — payment for ${opts.studentName}`,
      'metadata[enrollmentId]': opts.enrollmentId,
      'payment_intent_data[metadata][enrollmentId]': opts.enrollmentId,
      success_url: `${opts.origin}/portal/?s=${opts.enrollmentId}&paid={CHECKOUT_SESSION_ID}`,
      cancel_url: `${opts.origin}/portal/?s=${opts.enrollmentId}`,
    },
  })
  return s.url as string
}

/** Records a completed Checkout Session as a payment. Safe to call more than once. */
export async function recordCheckoutSession(sessionId: string): Promise<boolean> {
  const s = await stripe(`checkout/sessions/${encodeURIComponent(sessionId)}`)
  if (s.payment_status !== 'paid') return false
  const enrollmentId = s.metadata?.enrollmentId as string | undefined
  if (!enrollmentId) return false
  return update((d) => {
    const e = d.enrollments.find((x) => x.id === enrollmentId)
    if (!e || e.payments.some((p) => p.stripeSessionId === s.id)) return false
    e.payments.push({
      id: newId(),
      date: new Date((s.created as number) * 1000).toISOString().slice(0, 10),
      amount: s.amount_total as number,
      method: 'card',
      note: 'Paid online',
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
