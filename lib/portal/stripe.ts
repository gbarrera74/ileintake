import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'
import { update, newId } from './store'
import { audit } from './audit'
import { sendEmail } from './email'
import { testMode } from './testmode'
import { sendPaymentNotice, payerName } from './paymentNotice'
import type { Enrollment, PaymentAlert } from './types'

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
export type PayMethod = 'card' | 'klarna' | 'affirm' | 'us_bank_account'
export const PAY_METHODS: PayMethod[] = ['card', 'klarna', 'affirm', 'us_bank_account']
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
  // The family picks how to pay before the form opens, and the form offers only that method, so a
  // card can never skip the fee. Each method must be turned on in Stripe → Settings → Payment methods.
  const methods: Record<string, string> = { 'payment_method_types[0]': opts.method }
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
  const recorded = await update((d) => {
    const e = d.enrollments.find((x) => x.id === enrollmentId)
    if (!e || e.payments.some((p) => p.stripeSessionId === s.id)) return null
    e.payments.push({
      id: newId(),
      date: new Date((s.created as number) * 1000).toISOString().slice(0, 10),
      amount: base,
      method: type === 'card' ? 'card' : type === 'us_bank_account' ? 'transfer' : 'other',
      note: `Paid online (${via})${fee ? ` + ${usd(fee)} card fee` : ''}`,
      fee: fee || undefined,
      stripeSessionId: s.id,
      stripePaymentIntent: (s.payment_intent?.id as string | undefined) ?? (typeof s.payment_intent === 'string' ? s.payment_intent : undefined),
    })
    return e
  })
  if (recorded) {
    await audit('stripe', 'recorded online payment', `${recorded.student.firstName} ${recorded.student.lastName}`, `${usd(base)} by ${via}${fee ? ` + ${usd(fee)} card fee` : ''}`)
    const email = (s.customer_details?.email as string | undefined) ?? (s.customer_email as string | undefined)
    await sendPaymentNotice(recorded, { amount: base, fee, how: `Online by ${via}`, paidBy: payerName(recorded, email, s.customer_details?.name as string | undefined) })
  }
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

// ── Everything else Stripe tells us about: failed bank payments, refunds, disputes ──
//
// A payment that comes back to the family must not stay on the ledger as money received.
// Refunds and lost disputes are recorded as negative payments (so the balance owing goes back up),
// and every one of these also raises an alert for staff on the student's page and the dashboard.

type StripeEvent = { id: string; type: string; data: { object: Record<string, any> } } // eslint-disable-line @typescript-eslint/no-explicit-any

const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

/** Which student a payment intent belongs to (set when the Checkout Session was made). */
async function enrollmentIdFor(paymentIntent: unknown): Promise<string | undefined> {
  const id = typeof paymentIntent === 'string' ? paymentIntent : (paymentIntent as { id?: string } | null)?.id
  if (!id) return undefined
  const pi = await stripe(`payment_intents/${encodeURIComponent(id)}`)
  return pi.metadata?.enrollmentId as string | undefined
}

async function notifyOffice(subject: string, lines: string[]) {
  if (testMode()) return
  const to = (process.env.CONTACT_TO || 'info@irishlifeexperience.com').split(',')[0].trim()
  try { await sendEmail({ to, subject, text: lines.join('\n') }) } catch (e) { console.error('[stripe] office email failed', (e as Error).message) }
}

/**
 * Notes the event on the student: an alert for staff and, for money that went back, a negative payment.
 * `give` is how much of the Stripe amount to take off the ledger (the card fee never counted toward the balance).
 * Safe to call twice for the same event.
 */
async function recordReturn(enrollmentId: string, alert: PaymentAlert, ledger?: { id: string; stripeRefundId: string; paymentIntent?: string; stripeAmount: number }) {
  let who = ''
  const fresh = await update((d) => {
    const e = d.enrollments.find((x) => x.id === enrollmentId)
    if (!e) return false
    who = `${e.student.firstName} ${e.student.lastName}`
    if ((e.paymentAlerts ?? []).some((a) => a.id === alert.id)) return false
    ;(e.paymentAlerts ??= []).push(alert)
    if (ledger && !e.payments.some((p) => p.stripeRefundId === ledger.stripeRefundId)) {
      // Take back the same share of the refund that the original payment put on the ledger.
      const original = e.payments.find((p) => ledger.paymentIntent && p.stripePaymentIntent === ledger.paymentIntent)
      const share = original ? original.amount / (original.amount + (original.fee ?? 0)) : 1
      const amount = Math.round(ledger.stripeAmount * share)
      e.payments.push({ id: newId(), date: new Date().toISOString().slice(0, 10), amount: -amount, method: original?.method ?? 'other', note: alert.note, stripeRefundId: ledger.stripeRefundId })
      alert.note += original ? '' : ' Could not match the original payment, so the full amount was taken off the ledger; please check it.'
    }
    return true
  })
  if (!fresh) return
  await audit('stripe', `payment ${alert.kind}`, who, alert.note)
  await notifyOffice(`Payment ${alert.kind}: ${who}`, [alert.note, '', 'Review it in the staff dashboard under the student, then mark it handled.'])
}

export async function handleStripeEvent(ev: StripeEvent): Promise<void> {
  const o = ev.data.object
  switch (ev.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await recordCheckoutSession(o.id)
      return

    case 'checkout.session.async_payment_failed': {
      const enrollmentId = o.metadata?.enrollmentId as string | undefined
      if (!enrollmentId) return
      const base = Number(o.metadata?.baseAmount) || (o.amount_total as number) || 0
      await recordReturn(enrollmentId, { id: ev.id, kind: 'failed', at: new Date().toISOString(), amount: base, note: `A bank payment of ${usd(base)} did not go through. It was not added to the balance; the family may need to try again.` })
      return
    }

    case 'charge.refunded': {
      const enrollmentId = await enrollmentIdFor(o.payment_intent)
      if (!enrollmentId) return
      const list = await stripe(`refunds?charge=${encodeURIComponent(o.id)}&limit=100`)
      for (const r of list.data as { id: string; amount: number; status: string }[]) {
        if (r.status !== 'succeeded') continue
        await recordReturn(enrollmentId, { id: r.id, kind: 'refund', at: new Date().toISOString(), amount: r.amount, note: `${usd(r.amount)} was refunded through Stripe and taken off the ledger.` },
          { id: r.id, stripeRefundId: r.id, paymentIntent: typeof o.payment_intent === 'string' ? o.payment_intent : undefined, stripeAmount: r.amount })
      }
      return
    }

    case 'charge.dispute.created': {
      const enrollmentId = await enrollmentIdFor(o.payment_intent)
      if (!enrollmentId) return
      await recordReturn(enrollmentId, { id: o.id, kind: 'dispute', at: new Date().toISOString(), amount: o.amount, note: `The card holder disputed ${usd(o.amount)} (${String(o.reason ?? 'no reason given').replace(/_/g, ' ')}). The money is on hold with Stripe; respond in the Stripe dashboard before the deadline.` })
      return
    }

    case 'charge.dispute.closed': {
      const enrollmentId = await enrollmentIdFor(o.payment_intent)
      if (!enrollmentId) return
      if (o.status === 'lost') {
        await recordReturn(enrollmentId, { id: `${o.id}:lost`, kind: 'dispute', at: new Date().toISOString(), amount: o.amount, note: `The dispute for ${usd(o.amount)} was lost, so the money went back to the card holder and was taken off the ledger.` },
          { id: `${o.id}:lost`, stripeRefundId: `${o.id}:lost`, paymentIntent: typeof o.payment_intent === 'string' ? o.payment_intent : undefined, stripeAmount: o.amount })
      } else {
        await update((d) => {
          const a = d.enrollments.find((x) => x.id === enrollmentId)?.paymentAlerts?.find((x) => x.id === o.id)
          if (a && !a.resolvedAt) { a.resolvedAt = new Date().toISOString(); a.resolvedBy = `Stripe (dispute ${String(o.status)})` }
        })
      }
      return
    }
  }
}

/** Staff have looked at an alert. */
export const openAlerts = (e: Enrollment) => (e.paymentAlerts ?? []).filter((a) => !a.resolvedAt)
