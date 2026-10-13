import { NextRequest, NextResponse } from 'next/server'
import { verifyWebhook, recordCheckoutSession } from '@/lib/portal/stripe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Stripe calls this when a Checkout payment completes, so card payments land on
// the family's dashboard even if they close the browser before returning.
export async function POST(req: NextRequest) {
  const payload = await req.text()
  if (!verifyWebhook(payload, req.headers.get('stripe-signature'))) {
    return NextResponse.json({ error: 'bad-signature' }, { status: 400 })
  }
  const event = JSON.parse(payload)
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    try {
      await recordCheckoutSession(event.data.object.id)
    } catch (e) {
      console.error('[stripe] record failed', (e as Error).message)
      return NextResponse.json({ error: 'record-failed' }, { status: 500 }) // Stripe will retry
    }
  }
  return NextResponse.json({ received: true })
}
