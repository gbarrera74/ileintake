import 'server-only'
import { parts } from '@/lib/program'
import { read, update, newId, isActive, isoToday, daysUntil, money, balance, formDone } from './store'
import { createLoginToken } from './session'
import { sendEmail } from './email'
import { testMode } from './testmode'
import { audit } from './audit'
import { REQUIRED_ONLINE, medicalComplete, onlineDone } from './online'
import type { Campaign, CampaignAudience, CampaignTrigger, Enrollment, Trip } from './types'

// Scheduled emails to accepted families: staff write an email once, choose when it
// goes (a date, days before departure, days after return, or days after a family
// is accepted) and who gets it (everyone, or only families still missing
// something). The daily run sends it on the day, once per family, with a personal
// sign-in button. Catch-up: if the server missed a day, it still goes out within
// CATCH_UP_DAYS; older ones are never blasted out late.

const CATCH_UP_DAYS = 3
const LINK_MINUTES = 3 * 24 * 60

export const AUDIENCES: { value: CampaignAudience; label: string }[] = [
  { value: 'all', label: 'All accepted families' },
  { value: 'missing_docs', label: 'Families still missing any document (Forms, headshot, insurance, and passport)' },
  { value: 'missing_forms', label: 'Families still missing a required ILE form' },
  { value: 'missing_passport', label: 'Families without a passport on file' },
  { value: 'missing_medical', label: 'Families who haven’t filled in medical and emergency info' },
  { value: 'balance_owing', label: 'Families with a balance owing' },
  { value: 'paid_in_full', label: 'Families paid in full' },
]

export const MERGE_FIELDS: [string, string][] = [
  ['{{parent_first}}', 'Parent’s first name'],
  ['{{student_first}}', 'Student’s first name'],
  ['{{student_name}}', 'Student’s full name'],
  ['{{trip_name}}', 'Trip name'],
  ['{{departure_date}}', 'Departure date'],
  ['{{return_date}}', 'Return date'],
  ['{{days_to_go}}', 'Days until departure'],
  ['{{balance}}', 'Balance owing'],
  ['{{missing_items}}', 'What’s still missing (Documents and medical info)'],
]

const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
const longDate = (iso: string) => { const p = parts(iso); return `${p.weekday}, ${p.month} ${p.day}, ${p.year}` }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function describeTrigger(t: CampaignTrigger) {
  switch (t.type) {
    case 'date': return `On ${longDate(t.date)}`
    case 'beforeDeparture': return t.days === 0 ? 'On Departure Day' : `${t.days} Day${t.days === 1 ? '' : 's'} Before Departure`
    case 'afterReturn': return t.days === 0 ? 'On Return Day' : `${t.days} Day${t.days === 1 ? '' : 's'} After Return`
    case 'afterAcceptance': return t.days === 0 ? 'The Day a Family Is Accepted' : `${t.days} Day${t.days === 1 ? '' : 's'} After a Family Is Accepted`
  }
}

/** When a family was accepted (best available record). */
const acceptedOn = (e: Enrollment) => (e.review?.decision === 'approved' ? e.review.at : e.statusChangedAt ?? e.welcomeSentAt ?? e.createdAt).slice(0, 10)

/** The day this email is due for this family. */
export function sendDate(c: Campaign, trip: Trip, e?: Enrollment): string | undefined {
  const t = c.trigger
  if (t.type === 'date') return t.date
  if (t.type === 'beforeDeparture') return addDays(trip.departs, -t.days)
  if (t.type === 'afterReturn') return addDays(trip.returns, t.days)
  return e ? addDays(acceptedOn(e), t.days) : undefined
}

export function missingItems(e: Enrollment, trip: Trip): string[] {
  const has = (k: string) => (e.uploads ?? []).some((u) => u.kind === k)
  const out = [
    ...REQUIRED_ONLINE.filter((f) => !onlineDone(e, f.id)).map((f) => f.title),
    ...trip.forms.filter((f) => f.required && !formDone(e, f)).map((f) => f.title),
  ]
  if (!has('passport')) out.push('Passport photo page')
  if (!has('photo')) out.push(`Current headshot of ${e.student.firstName}`)
  if (!has('insurance')) out.push('Health insurance card')
  if (!has('eta')) out.push('UK ETA approval (apply at gov.uk/eta)')
  if (!medicalComplete(e)) out.push('Medical and emergency information')
  return out
}

export function inAudience(c: Campaign, e: Enrollment, trip: Trip) {
  if (!isActive(e)) return false
  const has = (k: string) => (e.uploads ?? []).some((u) => u.kind === k)
  switch (c.audience) {
    case 'all': return true
    case 'missing_docs': return missingItems(e, trip).some((m) => m !== 'Medical and emergency information')
    case 'missing_forms': return REQUIRED_ONLINE.some((f) => !onlineDone(e, f.id)) || trip.forms.some((f) => f.required && !formDone(e, f))
    case 'missing_passport': return !has('passport')
    case 'missing_medical': return !medicalComplete(e)
    case 'balance_owing': return balance(e) > 0
    case 'paid_in_full': return balance(e) === 0
  }
}

export function recipients(c: Campaign, e: Enrollment) {
  const list = e.guardians.filter((g) => g.email).map((g) => ({ name: g.name, email: g.email, isStudent: false }))
  if (c.includeStudents && e.student.email) list.push({ name: e.student.firstName, email: e.student.email, isStudent: true })
  return list
}

export function render(c: Campaign, e: Enrollment, trip: Trip, to: { name: string; isStudent: boolean }, link: string) {
  const first = (to.isStudent ? e.student.firstName : to.name.trim().split(/\s+/)[0]) || 'ILE Family'
  const missing = missingItems(e, trip)
  const fields: Record<string, string> = {
    '{{parent_first}}': first,
    '{{student_first}}': e.student.firstName,
    '{{student_name}}': `${e.student.firstName} ${e.student.lastName}`,
    '{{trip_name}}': trip.name,
    '{{departure_date}}': longDate(trip.departs),
    '{{return_date}}': longDate(trip.returns),
    '{{days_to_go}}': String(Math.max(0, daysUntil(trip.departs))),
    '{{balance}}': money(balance(e)),
    '{{missing_items}}': missing.length ? missing.map((m) => `• ${m}`).join('\n') : '• Nothing. You’re all set!',
  }
  const fill = (s: string) => s.replace(/\{\{\s*\w+\s*\}\}/g, (m) => fields[m.replace(/\s/g, '')] ?? m)
  const subject = fill(c.subject)
  const body = fill(c.body)
  const text = `${body}\n\nOpen ${e.student.firstName}'s dashboard: ${link}\n(The link signs you in and works once within 3 days. After that, sign in at portal.irishlifeexperience.com.)\n\nQuestions? Reply to this e-mail or call 855-IRISH-LIFE.`
  const paras = body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#07583D;">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Permanent+Marker&display=swap" rel="stylesheet"></head><body style="margin:0;padding:0;background:#eef2ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ec;padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce6d6;font-family:Helvetica,Arial,sans-serif;">
  <tr><td style="height:5px;background:#70C52E;font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td style="background:#07583D;padding:28px 32px;text-align:center;">
    <div style="color:#ffffff;font-size:12px;letter-spacing:4px;font-weight:700;text-transform:uppercase;">Irish Life Experience</div>
    <div style="width:44px;height:2px;background:#70C52E;margin:14px auto;font-size:0;line-height:0;">&nbsp;</div>
    <div style="color:#70C52E;font-size:26px;font-weight:700;line-height:1.25;font-family:'Permanent Marker',Helvetica,Arial,sans-serif;">${esc(subject)}</div>
  </td></tr>
  <tr><td style="padding:28px 32px 8px;">${paras}
    <div style="text-align:center;margin:22px 0 10px;"><a href="${esc(link)}" style="display:inline-block;background:#07583D;color:#fff;font-weight:700;font-size:16px;text-decoration:none;padding:15px 34px;border-radius:999px;letter-spacing:.3px;">Open ${esc(to.isStudent ? 'Your' : `${e.student.firstName}’s`)} Dashboard</a></div>
    <p style="margin:0 0 24px;font-size:13px;color:#4f6b5e;text-align:center;">The button signs you in and works once within 3 days. Questions? Just reply to this e-mail or call 855-IRISH-LIFE.</p>
  </td></tr>
  <tr><td style="height:5px;background:#70C52E;font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td style="background:#07583D;padding:18px 32px;font-size:12px;line-height:1.6;color:#cfe8d9;text-align:center;">Irish Life Experience · 855-IRISH-LIFE · <a href="mailto:info@irishlifeexperience.com" style="color:#92D557;text-decoration:none;">info@irishlifeexperience.com</a></td></tr>
</table></td></tr></table></body></html>`
  return { subject, text, html }
}

/** Families this email goes to today (or would, for a preview). */
export function dueToday(c: Campaign, data: { enrollments: Enrollment[]; trips: Trip[] }, today = isoToday()) {
  const trip = data.trips[0]
  return data.enrollments.filter((e) => {
    if (c.sent[e.id] || !inAudience(c, e, trip)) return false
    const d = sendDate(c, trip, e)
    return Boolean(d && d <= today && daysUntil(d, today) >= -CATCH_UP_DAYS)
  })
}

async function deliver(c: Campaign, e: Enrollment, trip: Trip, origin: string) {
  if (testMode()) return true
  let ok = true
  for (const r of recipients(c, e)) {
    const link = `${origin}/portal/verify/?t=${await createLoginToken('family', r.email, LINK_MINUTES)}`
    try { await sendEmail({ to: r.email, ...render(c, e, trip, r, link) }) }
    catch (err) { console.error('[portal] scheduled email failed', (err as Error).message); ok = false }
  }
  return ok
}

/** The daily run: every enabled email that's due today goes to its families, once each. */
export async function runCampaigns(origin: string, by = 'scheduled e-mails') {
  const data = await read()
  const trip = data.trips[0]
  let sent = 0, failed = 0
  for (const c of (data.campaigns ?? []).filter((x) => x.enabled)) {
    for (const e of dueToday(c, data)) {
      if (!(await deliver(c, e, trip, origin))) { failed++; continue }
      sent++
      await update((d) => { const x = d.campaigns?.find((y) => y.id === c.id); if (x) x.sent[e.id] = new Date().toISOString() })
      await audit(by, testMode() ? `scheduled email (test, not emailed): ${c.name}` : `sent scheduled email: ${c.name}`, `${e.student.firstName} ${e.student.lastName}`)
    }
  }
  return { sent, failed }
}

/** Staff "Send now": every matching family that hasn't had it yet, regardless of date. */
export async function sendCampaignNow(id: string, origin: string, by: string) {
  const data = await read()
  const trip = data.trips[0]
  const c = data.campaigns?.find((x) => x.id === id)
  if (!c) return { sent: 0, failed: 0 }
  let sent = 0, failed = 0
  for (const e of data.enrollments.filter((x) => !c.sent[x.id] && inAudience(c, x, trip))) {
    if (!(await deliver(c, e, trip, origin))) { failed++; continue }
    sent++
    await update((d) => { const x = d.campaigns?.find((y) => y.id === id); if (x) x.sent[e.id] = new Date().toISOString() })
    await audit(by, testMode() ? `scheduled email (test, not emailed): ${c.name}` : `sent scheduled email now: ${c.name}`, `${e.student.firstName} ${e.student.lastName}`)
  }
  return { sent, failed }
}

/** Sends one copy to a Staff member to check how it looks. */
export async function sendCampaignTest(id: string, to: string, origin: string) {
  const data = await read()
  const trip = data.trips[0]
  const c = data.campaigns?.find((x) => x.id === id)
  const e = data.enrollments.find((x) => isActive(x)) ?? data.enrollments[0]
  if (!c || !e) return 'none'
  if (testMode()) return 'test'
  const msg = render(c, e, trip, { name: e.guardians[0]?.name ?? '', isStudent: false }, `${origin}/login/`)
  await sendEmail({ to, ...msg, subject: `[TEST] ${msg.subject}` })
  return 'sent'
}

/** Starter emails for ILE's usual deadlines, created switched off so staff can review the wording first. */
export function starterCampaigns(): Campaign[] {
  const now = new Date().toISOString()
  const mk = (name: string, trigger: CampaignTrigger, audience: CampaignAudience, subject: string, body: string, includeStudents = false): Campaign =>
    ({ id: newId(), name, enabled: false, trigger, audience, includeStudents, subject, body, sent: {}, createdAt: now, updatedAt: now })
  return [
    mk('Forms check-in (2 weeks after acceptance)', { type: 'afterAcceptance', days: 14 }, 'missing_docs',
      'A quick check-in on {{student_first}}’s forms',
      'Dear {{parent_first}},\n\nWe hope you’re as excited as we are about {{student_first}}’s summer in Ireland! A quick reminder that these are still to come:\n\n{{missing_items}}\n\nYou can upload everything from {{student_first}}’s dashboard. Original forms that need a notary go to the office by mail.\n\nThank you!\nThe ILE Team'),
    mk('Passport check (120 days before departure)', { type: 'beforeDeparture', days: 120 }, 'missing_passport',
      'Passport check for {{student_first}}',
      'Dear {{parent_first}},\n\nWe leave for Ireland in {{days_to_go}} days, and we don’t have a copy of {{student_first}}’s passport yet. Passports must be valid for at least six months after we return on {{return_date}}, and new ones can take several weeks, so please check it now.\n\nOnce you have it, upload a photo of the photo page on {{student_first}}’s dashboard.\n\nThe ILE Team'),
    mk('Medical and emergency info (60 days before departure)', { type: 'beforeDeparture', days: 60 }, 'missing_medical',
      'Please add {{student_first}}’s medical and emergency details',
      'Dear {{parent_first}},\n\nTo take good care of {{student_first}} in Ireland we need their allergies, dietary needs, doctor, emergency contacts, and medications. It takes about five minutes on the dashboard’s Medical and travel page.\n\nThank you!\nThe ILE Team'),
    mk('Documents deadline (45 days before departure)', { type: 'beforeDeparture', days: 45 }, 'missing_docs',
      'Final reminder: Documents for {{student_first}}',
      'Dear {{parent_first}},\n\nWe’re {{days_to_go}} days from departure and still need:\n\n{{missing_items}}\n\nPlease upload these from {{student_first}}’s dashboard as soon as you can, or call us at 855-IRISH-LIFE if anything is holding you up.\n\nThe ILE Team'),
    mk('Handbook and packing (June 1)', { type: 'date', date: `${new Date().getFullYear() + (new Date().getMonth() >= 6 ? 1 : 0)}-06-01` }, 'paid_in_full',
      'Your ILE handbook and packing list',
      'Dear {{parent_first}},\n\nThe big day is getting close! {{student_first}}’s flight details, handbook, and packing list are now on the dashboard. Please read the handbook together and start packing: A rain jacket and comfortable walking shoes top the list.\n\nThe ILE Team', true),
    mk('One week to go', { type: 'beforeDeparture', days: 7 }, 'all',
      'One week until Ireland!',
      'Dear {{parent_first}},\n\nJust one week until we fly to Ireland on {{departure_date}}! Please double-check the packing list, flight details and meeting time on {{student_first}}’s dashboard, and make sure the passport is packed.\n\nSee you at Logan!\nThe ILE Team', true),
    mk('Welcome home (3 days after return)', { type: 'afterReturn', days: 3 }, 'all',
      'Welcome home, and thank you!',
      'Dear {{parent_first}},\n\nWelcome home! Thank you for sharing {{student_first}} with us this summer. We’d love to hear how it went: Just reply to this e-mail with any photos, stories, or thoughts.\n\nGo raibh maith agat,\nThe ILE Team'),
  ]
}
