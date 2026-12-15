import { NextRequest, NextResponse } from 'next/server'
import { PORTAL_ORIGIN } from '@/lib/seo/site'
import { sessionEmail, isFamilyOf } from '@/lib/portal/session'
import { read, balance, scheduleStatus } from '@/lib/portal/store'
import { createCheckout, stripeEnabled, PAY_METHODS, type PayMethod } from '@/lib/portal/stripe'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'

/** Smallest "another amount" payment (Affirm's own minimum is $50). Keep in step with PayOnline.tsx. */
const MIN_OTHER = 5000
const usd = (c: number) => (c / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0 })
export const dynamic = 'force-dynamic'

// Creates a Checkout Session for the embedded payment form and returns its client secret.
// Only a signed-in family member can pay, only towards their own student, and never more than is owed.
export async function POST(req: NextRequest) {
  const email = await sessionEmail('family')
  if (!email || !stripeEnabled()) return NextResponse.json({ error: 'Not available' }, { status: 403 })
  const { enrollmentId, amount: choice, method, otherCents } = (await req.json().catch(() => ({}))) as { enrollmentId?: string; amount?: string; method?: string; otherCents?: number }
  const e = (await read()).enrollments.find((x) => x.id === enrollmentId)
  if (!e || !isFamilyOf(email, e)) {
    await audit(email, 'online payment refused', e ? `${e.student.firstName} ${e.student.lastName}` : String(enrollmentId), 'not this family’s student')
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const due = balance(e)
  const nextDue = scheduleStatus(e).find((s) => s.remaining > 0)?.remaining ?? due
  // "Another amount": families may pay any amount, any time, as long as the balance is paid by the final due date.
  if (choice === 'other') {
    const other = Math.round(Number(otherCents))
    if (!Number.isFinite(other) || other < Math.min(MIN_OTHER, due) || other > due) {
      return NextResponse.json({ error: `Please enter an amount between ${usd(Math.min(MIN_OTHER, due))} and ${usd(due)}` }, { status: 400 })
    }
  }
  const amount = choice === 'other' ? Math.round(Number(otherCents)) : choice === 'next' ? nextDue : due
  if (amount < 100) return NextResponse.json({ error: 'Nothing to pay' }, { status: 400 })

  try {
    const payMethod = PAY_METHODS.includes(method as PayMethod) ? (method as PayMethod) : 'card'
    await audit(email, 'started online payment', `${e.student.firstName} ${e.student.lastName}`, `${(amount / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })} by ${payMethod}`)
    const client_secret = await createCheckout({
      enrollmentId: e.id,
      studentName: `${e.student.firstName} ${e.student.lastName}`,
      amountCents: amount,
      email,
      origin: process.env.NODE_ENV === 'production' ? PORTAL_ORIGIN : req.nextUrl.origin,
      method: PAY_METHODS.includes(method as PayMethod) ? (method as PayMethod) : 'card',
    })
    return NextResponse.json({ client_secret })
  } catch (err) {
    console.error('[portal] checkout session failed', (err as Error).message)
    return NextResponse.json({ error: 'Payment is unavailable right now' }, { status: 502 })
  }
}
