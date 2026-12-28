import 'server-only'
import { parts } from '@/lib/program'
import { read, update, scheduleStatus, daysUntil, isoToday, isActive, money, checksOnTheWay, officeAddress } from './store'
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

const LINK_MINUTES = 3 * 24 * 60
const longDate = (iso: string) => { const p = parts(iso); return `${p.weekday}, ${p.month} ${p.day}` }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Brand palette, matching the acceptance/welcome e-mail (see welcome.ts).
const GREEN = '#07583D', LEAF = '#70C52E', GOLD = '#92D557', INK = '#07583D', MUTED = '#4f6b5e'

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
  const subject = `Reminder: ${money(r.remaining)} ILE payment for ${name} due ${r.days <= 1 ? when : longDate(r.due)}.`
  const hello = `Dear ${to.name.trim().split(/\s+/)[0] || 'ILE Family'},`
  // Overdue (manual "send now" on a past-due installment): past tense, and `when`
  // already carries the date, so don't also append it in parentheses.
  const dueVerb = r.days < 0 ? 'was due' : 'is due'
  const intro = `A friendly reminder that ${name}'s ${r.label} of ${money(r.remaining)} for ${trip.name} ${dueVerb} ${when}${r.days === 0 || r.days === 1 ? ` (${longDate(r.due)})` : ''}.`
  const address = officeAddress(trip)
  const card = stripeEnabled() ? `Pay from your dashboard with Affirm, Klarna, or your US bank account (No fee), or by credit or debit card (${money(r.remaining)} plus a 3% card processing fee of ${money(cardFee(r.remaining))}).` : ''
  const check = `Or mail a check payable to "Irish Life Experience"${address ? ` to ${address.split('\n').map((l) => l.trim()).filter(Boolean).join(', ')}` : ' (call 855-IRISH-LIFE for our mailing address)'}; checks have no fee.`
  const done = "Already sent it? Thank you, and please ignore this e-mail; checks can take a few days to reach us."
  const text = [hello, '', intro, '', card, check, '', `Open ${name}'s Dashboard: ${link}`, '(The link signs you in and works once within 3 days. After that, sign in at portal.irishlifeexperience.com.)', '', done, '', 'Questions? Reply to this e-mail or call 855-IRISH-LIFE.', '', '-The ILE Team'].filter((l, i, a) => l || a[i - 1]).join('\n')
  const p = (t: string, st = '') => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${INK};${st}">${t}</p>`
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Permanent+Marker&display=swap" rel="stylesheet"></head><body style="margin:0;padding:0;background:#eef2ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ec;padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce6d6;font-family:Helvetica,Arial,sans-serif;">
  <tr><td style="height:5px;background:${LEAF};font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td style="background:${GREEN};padding:30px 32px;text-align:center;">
    <div style="color:#ffffff;font-size:12px;letter-spacing:4px;font-weight:700;text-transform:uppercase;">Payment Reminder</div>
    <div style="width:44px;height:2px;background:${LEAF};margin:14px auto;font-size:0;line-height:0;">&nbsp;</div>
    <div style="color:${LEAF};font-size:28px;font-weight:700;line-height:1.2;font-family:'Permanent Marker',Helvetica,Arial,sans-serif;">${esc(money(r.remaining))} due ${esc(r.days <= 1 ? when : longDate(r.due))}</div>
  </td></tr>
  <tr><td style="padding:28px 32px 8px;">
    ${p(esc(hello))}${p(esc(intro))}
    ${card ? p(esc(card), 'font-size:14px;') : ''}${p(esc(check), 'font-size:14px;')}
    <div style="text-align:center;margin:24px 0 10px;"><a href="${esc(link)}" style="display:inline-block;background:${GREEN};color:#fff;font-weight:700;font-size:16px;text-decoration:none;padding:15px 34px;border-radius:999px;letter-spacing:.3px;">Open ${esc(name)}’s Dashboard</a></div>
    ${p('The button signs you in and works once within 3 days. After that, sign in at portal.irishlifeexperience.com.', `font-size:13px;color:${MUTED};text-align:center;`)}
    ${p(esc(done), `font-size:14px;color:${MUTED};margin-top:18px;`)}
    ${p('Questions? Just reply to this e-mail or call <strong>855-IRISH-LIFE</strong>.')}${p('-The ILE Team', `margin-bottom:28px;color:${MUTED};`)}
  </td></tr>
  <tr><td style="height:5px;background:${LEAF};font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td style="background:${GREEN};padding:18px 32px;font-size:12px;line-height:1.6;color:#cfe8d9;text-align:center;">Irish Life Experience · 855-IRISH-LIFE · <a href="mailto:info@irishlifeexperience.com" style="color:${GOLD};text-decoration:none;">info@irishlifeexperience.com</a></td></tr>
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
  await audit(by, testMode() ? 'payment reminder (test, not emailed)' : 'sent payment reminder', `${e.student.firstName} ${e.student.lastName}`, `${s.label} ${money(s.remaining)} due ${s.due} (sent by Staff)`)
  return testMode() ? 'test' : 'sent'
}
