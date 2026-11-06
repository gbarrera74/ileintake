import { NextRequest, NextResponse } from 'next/server'
import { verifyWebhook, handleStripeEvent } from '@/lib/portal/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Stripe calls this when a Checkout payment completes, so card payments land on
// the family's dashboard even if they close the browser before returning. It also
// reports failed bank payments, refunds and disputes, so the ledger stays true.
// In the Stripe dashboard, send this endpoint: checkout.session.completed,
// checkout.session.async_payment_succeeded, checkout.session.async_payment_failed,
// charge.refunded, charge.dispute.created and charge.dispute.closed.
export async function POST(req: NextRequest) {
  const payload = await req.text()
  if (!verifyWebhook(payload, req.headers.get('stripe-signature'))) {
    return NextResponse.json({ error: 'bad-signature' }, { status: 400 })
  }
  const event = JSON.parse(payload)
  try {
    await handleStripeEvent(event)
  } catch (e) {
    console.error('[stripe] event failed', event?.type, (e as Error).message)
    return NextResponse.json({ error: 'record-failed' }, { status: 500 }) // Stripe will retry
  }
  return NextResponse.json({ received: true })
}
