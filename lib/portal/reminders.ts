import 'server-only'
import { parts } from '@/lib/program'
import { read, update, scheduleStatus, daysUntil, isoToday, isActive, money, checksOnTheWay } from './store'
import { createLoginToken } from './session'
import { sendEmail } from './email'
import { stripeEnabled, cardFee } from './stripe'
import { testMode } from './testmode'
import { audit } from './audit'
import type { Enrollment, Trip } from './types'

// Payment reminder emails. Once a day (see /api/portal/cron/reminders/) every
// accepted student's unpaid installments are checked; a parent gets one email a
// set number of days before each due date (by default 10, 7 and 3 days
// before). Paid installments are skipped, partial payments ask only for what's
// left, and each reminder goes out once. Students and applicants never get them.

export const DEFAULT_REMINDERS = { enabled: true, daysBefore: [10, 7, 3] }
export const reminderSettings = (t: Trip) => t.reminders ?? DEFAULT_REMINDERS

const LINK_MINUTES = 7 * 24 * 60
const longDate = (iso: string) => { const p = parts(iso); return `${p.weekday}, ${p.month} ${p.day}` }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export type DueReminder = { e: Enrollment; label: string; due: string; remaining: number; days: number; key: string }

/**
 * Reminders that should go out today. Each installment has one window per setting
 * (e.g. 7 → from 7 days out until the 1-day reminder takes over), so a missed day
 * still sends, but only the most current reminder, and never twice.
 */
export function dueReminders(enrollments: Enrollment[], trip: Trip, today = isoToday()): DueReminder[] {
  const set = reminderSettings(trip)
  const offsets = [...new Set(set.daysBefore)].filter((n) => n >= 0).sort((a, b) => b - a)
  const out: DueReminder[] = []
  for (const e of enrollments) {
    if (!isActive(e) || e.remindersPaused || !e.guardians.some((g) => g.email)) continue
    // A check is in the mail: don't nag while it's on its way (for up to three weeks).
    if (checksOnTheWay(e).some((c) => daysUntil(c.mailedOn, today) >= -21)) continue
    for (const s of scheduleStatus(e, today)) {
      if (s.remaining <= 0) continue
      const left = daysUntil(s.due, today)
      const i = offsets.findIndex((d, j) => left <= d && left > (offsets[j + 1] ?? -1))
      if (i < 0) continue
      const key = `${s.due}|${s.label}|${offsets[i]}`
      if (e.remindersSent?.[key]) continue
      out.push({ e, label: s.label, due: s.due, remaining: s.remaining, days: left, key })
    }
  }
  return out
}

export function buildReminder(r: { e: Enrollment; label: string; due: string; remaining: number; days: number }, trip: Trip, to: { name: string; email: string }, link: string) {
  const name = r.e.student.firstName
  const when = r.days === 0 ? 'today' : r.days === 1 ? 'tomorrow' : `on ${longDate(r.due)}`
  const subject = `Reminder: ${money(r.remaining)} ILE payment for ${name} due ${r.days <= 1 ? when : longDate(r.due)}`
  const hello = `Dear ${to.name.trim().split(/\s+/)[0] || 'ILE family'},`
  const intro = `A friendly reminder that ${name}'s ${r.label.toLowerCase()} of ${money(r.remaining)} for ${trip.name} is due ${when}${r.days > 1 ? '' : ` (${longDate(r.due)})`}.`
  const address = trip.mailingAddress?.trim()
  const card = stripeEnabled() ? `Pay from your dashboard with Klarna, Affirm or your U.S. bank account (no fee), or by credit or debit card (${money(r.remaining)} plus a 3% card processing fee of ${money(cardFee(r.remaining))}).` : ''
  const check = `Or mail a check payable to "Irish Life Experience"${address ? ` to ${address.split('\n').map((l) => l.trim()).filter(Boolean).join(', ')}` : ' (call 855-IRISH-LIFE for our mailing address)'}; checks have no fee.`
  const done = "Already sent it? Thank you, and please ignore this email; checks can take a few days to reach us."
  const text = [hello, '', intro, '', card, check, '', `Open ${name}'s dashboard: ${link}`, '(The link signs you in and works once within 7 days. After that, sign in at portal.irishlifeexperience.com.)', '', done, '', 'Questions? Reply to this email or call 855-IRISH-LIFE.', '', '— The ILE Team'].filter((l, i, a) => l || a[i - 1]).join('\n')
  const p = (t: string, st = '') => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1f2a22;${st}">${t}</p>`
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#eef2ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ec;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;font-family:Helvetica,Arial,sans-serif;">
  <tr><td style="background:#16401F;padding:22px 28px;"><div style="color:#F3C820;font-size:12px;letter-spacing:3px;font-weight:700;">PAYMENT REMINDER</div>
    <div style="color:#fff;font-size:24px;font-weight:700;margin-top:6px;">${esc(money(r.remaining))} due ${esc(r.days <= 1 ? when : longDate(r.due))}</div></td></tr>
  <tr><td style="padding:26px 28px 6px;">
    ${p(esc(hello))}${p(esc(intro))}
    ${card ? p(esc(card), 'font-size:14px;') : ''}${p(esc(check), 'font-size:14px;')}
    <div style="margin:20px 0 8px;"><a href="${esc(link)}" style="display:inline-block;background:#F3C820;color:#16401F;font-weight:700;font-size:16px;text-decoration:none;padding:13px 24px;border-radius:999px;">Open ${esc(name)}’s dashboard</a></div>
    ${p('The button signs you in and works once within 7 days. After that, sign in at portal.irishlifeexperience.com.', 'font-size:12.5px;color:#5b675e;')}
    ${p(esc(done), 'font-size:14px;color:#5b675e;margin-top:18px;')}
    ${p('Questions? Reply to this email or call <strong>855-IRISH-LIFE</strong>.')}${p('— The ILE Team', 'margin-bottom:24px;')}
  </td></tr>
</table></td></tr></table></body></html>`
  return { subject, text, html }
}

/** Emails one reminder to each parent on the account. Returns false if any email failed. */
async function deliver(r: { e: Enrollment; label: string; due: string; remaining: number; days: number }, trip: Trip, origin: string) {
  if (testMode()) return true
  let ok = true
  for (const g of r.e.guardians.filter((x) => x.email)) {
    const link = `${origin}/portal/verify/?t=${await createLoginToken('family', g.email, LINK_MINUTES)}`
    try {
      await sendEmail({ to: g.email, ...buildReminder(r, trip, g, link) })
    } catch (err) {
      console.error('[portal] reminder email failed', (err as Error).message)
      ok = false
    }
  }
  return ok
}

/** The daily run: sends every reminder due today and records it. */
export async function runReminders(origin: string, by = 'automatic reminders') {
  const data = await read()
  const trip = data.trips[0]
  if (!reminderSettings(trip).enabled) return { sent: 0, failed: 0, disabled: true }
  const due = dueReminders(data.enrollments, trip)
  let sent = 0, failed = 0
  for (const r of due) {
    if (!(await deliver(r, trip, origin))) { failed++; continue }
    sent++
    await update((d) => { const x = d.enrollments.find((y) => y.id === r.e.id); if (x) x.remindersSent = { ...x.remindersSent, [r.key]: new Date().toISOString() } })
    await audit(by, testMode() ? 'payment reminder (test, not emailed)' : 'sent payment reminder', `${r.e.student.firstName} ${r.e.student.lastName}`, `${r.label} ${money(r.remaining)} due ${r.due}`)
  }
  return { sent, failed, disabled: false }
}

/** A one-off reminder for the student's next unpaid installment (staff "Send a reminder now"). */
export async function sendReminderNow(e: Enrollment, trip: Trip, origin: string, by: string) {
  const s = scheduleStatus(e).find((x) => x.remaining > 0)
  if (!s || !isActive(e)) return 'none'
  const r = { e, label: s.label, due: s.due, remaining: s.remaining, days: daysUntil(s.due) }
  if (!(await deliver(r, trip, origin))) return 'error'
  await update((d) => { const x = d.enrollments.find((y) => y.id === e.id); if (x) x.remindersSent = { ...x.remindersSent, [`${s.due}|${s.label}|manual-${isoToday()}`]: new Date().toISOString() } })
  await audit(by, testMode() ? 'payment reminder (test, not emailed)' : 'sent payment reminder', `${e.student.firstName} ${e.student.lastName}`, `${s.label} ${money(s.remaining)} due ${s.due} (sent by staff)`)
  return testMode() ? 'test' : 'sent'
}
