import 'server-only'
import { PORTAL_ORIGIN } from '@/lib/seo/site'
import { sendEmail } from './email'
import { balance, money } from './store'
import type { Enrollment } from './types'

// "A payment was made" email to the ILE Team, sent whenever money is recorded on a student:
// an online payment (card, bank account, Klarna, Affirm), a mailed check marked received,
// or a payment staff enter by hand. Set PAYMENT_NOTICE_TO on the server (comma-separated)
// to change who gets it without a code change.
const DEFAULT_TO = [
  'maren@gobluetours.com',
  'tharrison@irishlifeexperience.com',
  'gbarrera@gobluetours.com',
  'josh@gobluetours.com',
]

export const paymentNoticeTo = () =>
  (process.env.PAYMENT_NOTICE_TO ? process.env.PAYMENT_NOTICE_TO.split(',') : DEFAULT_TO).map((x) => x.trim()).filter(Boolean)

/** Payer's name for a family email: the parent on file with that email, else the email itself. */
export function payerName(e: Enrollment, email?: string, nameFromStripe?: string) {
  const g = email ? e.guardians.find((x) => x.email.toLowerCase() === email.toLowerCase()) : undefined
  const name = g?.name || nameFromStripe
  return name && email ? `${name} (${email})` : name || email || 'Not known'
}

export async function sendPaymentNotice(e: Enrollment, p: {
  amount: number // cents counted toward the balance
  fee?: number // card fee paid on top, cents
  how: string // e.g. "Online by card", "Check #1042"
  paidBy: string // who paid
  recordedBy?: string // staff email, when staff entered it
  test?: boolean // the owners' "Send test payment email" button
}) {
  const student = `${e.student.firstName} ${e.student.lastName}`
  const total = p.amount + (p.fee ?? 0)
  const lines = [
    ...(p.test ? ['THIS IS A TEST. No payment was made and nothing was recorded. This is what the Team gets when a real payment comes in.', ''] : []),
    `A payment was made for ${student}.`,
    '',
    `Paid by: ${p.paidBy}`,
    `Payment: ${money(p.amount)}`,
    ...(p.fee ? [`Card fee: ${money(p.fee)}`, `Total charged: ${money(total)}`] : []),
    `How: ${p.how}`,
    ...(p.recordedBy ? [`Recorded by: ${p.recordedBy}`] : []),
    `Balance still owed: ${money(balance(e))}`,
    '',
    p.test ? `Staff dashboard: ${PORTAL_ORIGIN}/staff/payments/` : `See the student in the Staff dashboard: ${PORTAL_ORIGIN}/staff/students/${e.id}/`,
  ]
  const subject = `${p.test ? 'TEST: ' : ''}Payment received: ${money(total)} for ${student}`
  // One email each, so nobody sees a failure for someone else's address; never let this break the payment.
  const results = await Promise.all(paymentNoticeTo().map((to) =>
    sendEmail({ to, subject, text: lines.join('\n') }).then(() => ({ to, ok: true }), (err) => {
      console.error('[portal] payment notice failed', to, (err as Error).message)
      return { to, ok: false }
    }),
  ))
  return results
}

/** Owners' test: the same email for a made-up student and payment. Records nothing. */
export function sendTestPaymentNotice(by: string) {
  const sample = {
    id: 'test',
    student: { firstName: 'Sample', lastName: 'Student' },
    guardians: [{ name: 'Sample Parent', email: 'parent@example.com' }],
    price: 655000,
    payments: [{ id: 't', date: '2026-12-01', amount: 60000 + 25000, method: 'card' }],
  } as unknown as Enrollment
  return sendPaymentNotice(sample, { amount: 25000, fee: 750, how: 'Online by card', paidBy: 'Sample Parent (parent@example.com)', recordedBy: `${by} (test button)`, test: true })
}
