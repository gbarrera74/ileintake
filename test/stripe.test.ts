import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'crypto'
import { configure, emptyDatabase } from './_setup'

configure()
process.env.STRIPE_SECRET_KEY = 'sk_test_x'
process.env.STRIPE_PUBLISHABLE_KEY = 'pk_test_x'
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test'

let stripe: typeof import('../lib/portal/stripe')
let store: typeof import('../lib/portal/store')
let db: typeof import('../lib/portal/db')

// Stand-in for api.stripe.com.
const answers: Record<string, unknown> = {
  'checkout/sessions/cs_1': { id: 'cs_1', metadata: { enrollmentId: 'e1', baseAmount: '100000' }, payment_status: 'paid', status: 'complete', amount_total: 103000, created: 1760000000, payment_intent: { id: 'pi_1', payment_method: { type: 'card' } } },
  'payment_intents/pi_1': { id: 'pi_1', metadata: { enrollmentId: 'e1' } },
  'refunds': { data: [{ id: 're_1', amount: 51500, status: 'succeeded' }, { id: 're_pending', amount: 100, status: 'pending' }] },
}
const realFetch = globalThis.fetch
before(async () => {
  await emptyDatabase()
  globalThis.fetch = (async (url: string | URL) => {
    const path = String(url).replace('https://api.stripe.com/v1/', '').split('?')[0]
    const body = answers[path]
    return new Response(JSON.stringify(body ?? { error: { message: `no stub for ${path}` } }), { status: body ? 200 : 404 })
  }) as typeof fetch
  store = await import('../lib/portal/store')
  stripe = await import('../lib/portal/stripe')
  db = await import('../lib/portal/db')
  await store.update((d) => {
    d.enrollments.push({ id: 'e1', tripId: 'x', student: { firstName: 'Ann', lastName: 'Murphy' }, guardians: [], price: 600000, schedule: [], payments: [], checklist: [], createdAt: '2026-01-01T00:00:00Z' } as never)
  })
})
after(async () => { globalThis.fetch = realFetch; await db.pool().end() })

const ev = (id: string, type: string, object: Record<string, unknown>) => ({ id, type, data: { object } })
const get = async () => (await store.read()).enrollments.find((e) => e.id === 'e1')!

test('webhook signature: accepts a good one, refuses bad, stale or missing', () => {
  const payload = '{"id":"evt_1"}'
  const t = Math.floor(Date.now() / 1000)
  const sig = (time: number, secret = 'whsec_test') => `t=${time},v1=${createHmac('sha256', secret).update(`${time}.${payload}`).digest('hex')}`
  assert.equal(stripe.verifyWebhook(payload, sig(t)), true)
  assert.equal(stripe.verifyWebhook(payload, sig(t, 'whsec_wrong')), false)
  assert.equal(stripe.verifyWebhook(payload, sig(t - 3600)), false)
  assert.equal(stripe.verifyWebhook(payload + ' ', sig(t)), false)
  assert.equal(stripe.verifyWebhook(payload, null), false)
})

test('a completed checkout is recorded once: base amount counts, the card fee is kept apart', async () => {
  await stripe.handleStripeEvent(ev('evt_a', 'checkout.session.completed', { id: 'cs_1' }))
  await stripe.handleStripeEvent(ev('evt_a', 'checkout.session.completed', { id: 'cs_1' })) // Stripe retries
  const e = await get()
  assert.equal(e.payments.length, 1)
  assert.equal(e.payments[0].amount, 100000)
  assert.equal(e.payments[0].fee, 3000)
  assert.equal(e.payments[0].stripePaymentIntent, 'pi_1')
})

test('a refund comes off the ledger in proportion (not the fee), only once, and raises an alert', async () => {
  const charge = { id: 'ch_1', payment_intent: 'pi_1' }
  await stripe.handleStripeEvent(ev('evt_b', 'charge.refunded', charge))
  await stripe.handleStripeEvent(ev('evt_b2', 'charge.refunded', charge)) // same refund, new event
  const e = await get()
  const refunds = e.payments.filter((p) => p.stripeRefundId)
  assert.equal(refunds.length, 1, 'recorded twice')
  assert.equal(refunds[0].amount, -50000) // $515 of $1,030 refunded → half of the $1,000 that counted
  assert.equal(e.payments.reduce((s, p) => s + p.amount, 0), 50000)
  assert.equal(stripe.openAlerts(e).filter((a) => a.kind === 'refund').length, 1)
})

test('a failed bank payment raises an alert and changes no money', async () => {
  await stripe.handleStripeEvent(ev('evt_c', 'checkout.session.async_payment_failed', { id: 'cs_2', metadata: { enrollmentId: 'e1', baseAmount: '25000' } }))
  const e = await get()
  assert.ok(stripe.openAlerts(e).some((a) => a.kind === 'failed' && a.amount === 25000))
  assert.equal(e.payments.reduce((s, p) => s + p.amount, 0), 50000)
})

test('a dispute raises an alert; losing it takes the money off, winning it closes the alert', async () => {
  await stripe.handleStripeEvent(ev('evt_d', 'charge.dispute.created', { id: 'dp_1', payment_intent: 'pi_1', amount: 20600, reason: 'fraudulent' }))
  assert.ok(stripe.openAlerts(await get()).some((a) => a.id === 'dp_1'))
  await stripe.handleStripeEvent(ev('evt_e', 'charge.dispute.closed', { id: 'dp_1', payment_intent: 'pi_1', amount: 20600, status: 'won' }))
  assert.ok(!stripe.openAlerts(await get()).some((a) => a.id === 'dp_1'))

  await stripe.handleStripeEvent(ev('evt_f', 'charge.dispute.closed', { id: 'dp_2', payment_intent: 'pi_1', amount: 20600, status: 'lost' }))
  await stripe.handleStripeEvent(ev('evt_f', 'charge.dispute.closed', { id: 'dp_2', payment_intent: 'pi_1', amount: 20600, status: 'lost' }))
  const e = await get()
  assert.equal(e.payments.filter((p) => p.stripeRefundId === 'dp_2:lost').length, 1)
  assert.equal(e.payments.reduce((s, p) => s + p.amount, 0), 50000 - 20000) // $206 of $1,030 → $200 of the $1,000
})

test('events for something that is not ours are ignored', async () => {
  await stripe.handleStripeEvent(ev('evt_g', 'charge.refunded', { id: 'ch_9', payment_intent: 'pi_unknown' })).catch(() => undefined)
  await stripe.handleStripeEvent(ev('evt_h', 'customer.created', { id: 'cus_1' }))
  assert.equal((await get()).payments.filter((p) => p.stripeRefundId).length, 2)
})
