import 'server-only'
import { parts } from '@/lib/program'
import { money, etaDue } from './store'
import type { Enrollment, Trip, FormTemplate } from './types'

// The acceptance & welcome email: everything a newly accepted family needs in
// one message: sign-in button, which forms to mail and which to upload, the
// payment schedule, key dates and who to call. The blank forms ride along as
// attachments (see sendWelcome in actions.ts).

export type WelcomeFor = { name: string; email: string; isStudent: boolean }

const longDate = (iso: string) => { const p = parts(iso); return `${p.month} ${p.day}, ${p.year}` }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? ''

const GREEN = '#16401F'
const LEAF = '#74B843'
const GOLD = '#F3C820'
const INK = '#1f2a22'
const MUTED = '#5b675e'

type Step = { title: string; body: string; mailTo?: string }

function steps(e: Enrollment, trip: Trip): Step[] {
  const name = e.student.firstName
  const address = trip.mailingAddress?.trim()
  const mailTo = address || 'Call 855-IRISH-LIFE or email info@irishlifeexperience.com for our mailing address.'
  const formStep = (f: FormTemplate): Step => f.returnBy === 'mail'
    ? {
        title: `${f.title}${f.required ? '' : ' (optional)'}: mail us the original`,
        body: `${f.description ? `${f.description} ` : ''}Print the attached form, ${f.notarize ? 'sign it in front of a notary public, ' : 'sign it, '}and mail the original to the ILE office. We need the original paper copy, not a scan or photo, so please don't upload this one. Your dashboard will show it as received once it arrives.`,
        mailTo,
      }
    : {
        title: `${f.title}${f.required ? '' : ' (optional)'}: fill in and upload`,
        body: `${f.description ? `${f.description} ` : ''}Print the attached form, complete it, then upload a clear scan or phone photo on your dashboard under Forms & documents.`,
      }
  return [
    { title: 'Complete your forms online', body: `On ${name}'s dashboard, open Forms & documents to sign the Participant and Parent Release and fill in the flight, passport and medical forms. There's also a short form if you'd like high school credit.` },
    { title: 'Mail us two things', body: `1) The Participant and Parent Release: after signing it online, print it, sign it in front of a notary public, and mail the original. 2) A $100 medical deposit check made payable to "Irish Life Experience". We need both originals in our hands.`, mailTo },
    ...trip.forms.map(formStep),
    { title: 'Passport', body: `Upload a photo of ${name}'s passport photo page. It must be valid for at least six months after we return on ${longDate(trip.returns)}. If ${name} needs a passport, apply now, as it can take several weeks.` },
    { title: `A current headshot of ${name}`, body: `Upload a current head-and-shoulders photo, so our staff can recognise ${name} at the airport.` },
    { title: 'Health insurance', body: 'Upload proof of international health coverage (front and back of the card, or the policy letter).' },
    { title: 'UK Electronic Travel Authorisation (ETA)', body: `Every U.S. traveler to the UK needs their own ETA (£20 as of December 2026). Apply at gov.uk/eta or in the official UK ETA app once ${name}'s passport is ready; approval usually takes a day but can take up to three working days. It must be approved by ${longDate(etaDue(trip))}, two weeks before departure. Upload the approval on the dashboard.` },
  ]
}

function dashboardList(student: boolean) {
  return [
    'Count down to departure and see the day-by-day itinerary',
    'Sign the release and complete your flight, passport and medical forms',
    'Upload the passport photo page, a current headshot and insurance card',
    ...(student ? [] : ['See the payment schedule and pay online (card, Klarna, Affirm or bank account) or by check']),
    'Check the packing list, flights and who to contact',
  ]
}

export function buildWelcome(e: Enrollment, trip: Trip, to: WelcomeFor, link: string, opts: { stripe: boolean; attached: string[] }) {
  const name = e.student.firstName
  const year = trip.departs.slice(0, 4)
  const subject = to.isStudent
    ? `You're in! Welcome to the Irish Life Experience ${year}`
    : `Congratulations, ${name}! Accepted to the Irish Life Experience ${year}`
  const hello = to.isStudent ? `Hi ${name},` : `Dear ${firstName(to.name) || 'ILE family'},`
  const intro = to.isStudent
    ? `Congratulations, you've been accepted to ${trip.name}! From ${longDate(trip.departs)} to ${longDate(trip.returns)} you'll be living, learning and exploring in Ireland. Your parents have the forms and payment details; your dashboard has the itinerary, packing list and countdown.`
    : `We're delighted to tell you that ${name} has been accepted to ${trip.name}, from ${longDate(trip.departs)} to ${longDate(trip.returns)}. Welcome to the ILE family! Everything you need is below and on ${name}'s private family dashboard.`
  const list = to.isStudent ? [] : steps(e, trip)
  const address = trip.mailingAddress?.trim()
  const payHow = [
    opts.stripe ? 'Pay online from your dashboard (Make a payment): by credit or debit card (3% card processing fee), or with Klarna, Affirm or your U.S. bank account (no fee). Or pay' : 'Pay',
    `by check made payable to "Irish Life Experience"${address ? `, mailed to ${address.split('\n').map((l) => l.trim()).filter(Boolean).join(', ')}.` : '. Call 855-IRISH-LIFE or email info@irishlifeexperience.com for our mailing address.'}`,
    'Payments show on your dashboard as soon as we receive them.',
  ].join(' ')
  // Upcoming dates only, minus application deadlines (meaningless to a family that's already accepted).
  const dates = trip.importantDates.filter((d) => d.date >= new Date().toISOString().slice(0, 10) && !/application/i.test(d.label))
  const signInNote = `This button signs you straight in and works once within 3 days. After that, sign in any time at portal.irishlifeexperience.com with ${to.email}.`

  // ── Plain text ──
  const text = [
    `CONGRATULATIONS, ${name.toUpperCase()}!`, '', hello, '', intro, '',
    `OPEN ${to.isStudent ? 'YOUR' : `${name.toUpperCase()}'S`} DASHBOARD`, link, signInNote, '',
    (to.isStudent ? 'ON YOUR DASHBOARD' : `ON ${name.toUpperCase()}'S DASHBOARD`), ...dashboardList(to.isStudent).map((x) => `- ${x}`), '',
    ...(list.length ? ['WHAT WE NEED FROM YOU', ...list.flatMap((s, i) => [`${i + 1}. ${s.title}`, `   ${s.body}`, ...(s.mailTo ? [`   Mail to: ${s.mailTo.replace(/\n/g, ', ')}`] : [])]), ''] : []),
    ...(!to.isStudent && opts.attached.length ? [`Attached: ${opts.attached.join(', ')}. The blank forms are also on your dashboard.`, ''] : []),
    ...(!to.isStudent ? ['PAYMENT SCHEDULE', `Program price: ${money(e.price)}`, ...e.schedule.map((s) => `- ${s.label}: ${money(s.amount)}, due ${longDate(s.due)}`), payHow, ''] : []),
    ...(dates.length ? ['KEY DATES', ...dates.map((d) => `- ${longDate(d.date)}: ${d.label}`), ''] : []),
    'Questions? Reply to this email or call 855-IRISH-LIFE. We can’t wait to welcome ' + (to.isStudent ? 'you' : name) + ' to Ireland!',
    '', '— The ILE Team · info@irishlifeexperience.com · irishlifeexperience.com',
  ].join('\n')

  // ── HTML ──
  const h2 = (t: string) => `<h2 style="margin:28px 0 10px;font-size:17px;color:${GREEN};">${esc(t)}</h2>`
  const p = (t: string, style = '') => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${INK};${style}">${t}</p>`
  const stepsHtml = list.map((s, i) => `
    <tr><td style="vertical-align:top;padding:0 12px 16px 0;width:28px;">
      <div style="width:26px;height:26px;border-radius:13px;background:${LEAF};color:#fff;font-weight:700;font-size:13px;line-height:26px;text-align:center;">${i + 1}</div>
    </td><td style="vertical-align:top;padding:0 0 16px;">
      <div style="font-size:15px;font-weight:700;color:${INK};margin:2px 0 4px;">${esc(s.title)}</div>
      <div style="font-size:14px;line-height:1.55;color:${MUTED};">${esc(s.body)}</div>
      ${s.mailTo ? `<div style="margin-top:8px;padding:10px 12px;background:#f4f8f0;border-left:3px solid ${LEAF};font-size:14px;line-height:1.5;color:${INK};"><strong>Mail the original to:</strong><br>${esc(s.mailTo).replace(/\n/g, '<br>')}</div>` : ''}
    </td></tr>`).join('')
  const schedHtml = e.schedule.map((s) => `
    <tr><td style="padding:8px 0;border-bottom:1px solid #e6ebe4;font-size:14px;color:${INK};">${esc(s.label)}</td>
    <td style="padding:8px 0;border-bottom:1px solid #e6ebe4;font-size:14px;color:${MUTED};">Due ${esc(longDate(s.due))}</td>
    <td style="padding:8px 0;border-bottom:1px solid #e6ebe4;font-size:14px;color:${INK};text-align:right;font-weight:700;">${esc(money(s.amount))}</td></tr>`).join('')
  const datesHtml = dates.map((d) => `<li style="margin:0 0 6px;font-size:14px;color:${INK};"><strong>${esc(longDate(d.date))}</strong>: ${esc(d.label)}</li>`).join('')

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#eef2ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ec;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;font-family:Helvetica,Arial,sans-serif;">
  <tr><td style="background:${GREEN};padding:28px 32px;">
    <div style="color:${GOLD};font-size:12px;letter-spacing:3px;font-weight:700;">IRISH LIFE EXPERIENCE ${esc(year)}</div>
    <div style="color:#ffffff;font-size:26px;font-weight:700;line-height:1.25;margin-top:8px;">Congratulations, ${esc(name)}!</div>
  </td></tr>
  <tr><td style="padding:28px 32px 8px;">
    ${p(esc(hello))}
    ${p(esc(intro))}
    <div style="margin:22px 0 8px;"><a href="${esc(link)}" style="display:inline-block;background:${GOLD};color:${GREEN};font-weight:700;font-size:16px;text-decoration:none;padding:14px 26px;border-radius:999px;">Open ${to.isStudent ? 'your' : `${esc(name)}’s`} dashboard</a></div>
    ${p(esc(signInNote), `font-size:13px;color:${MUTED};`)}
    ${h2(to.isStudent ? 'On your dashboard' : `On ${name}’s dashboard`)}<ul style="margin:0 0 4px;padding-left:18px;font-size:14px;line-height:1.7;color:${INK};">${dashboardList(to.isStudent).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${list.length ? `${h2('What we need from you')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${stepsHtml}</table>` : ''}
    ${!to.isStudent && opts.attached.length ? p(`<strong>Attached:</strong> ${esc(opts.attached.join(', '))}. The blank forms are also on your dashboard.`, 'font-size:14px;') : ''}
    ${!to.isStudent ? `${h2('Payment schedule')}
      ${p(`Program price: <strong>${esc(money(e.price))}</strong>`, 'font-size:14px;')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${schedHtml}</table>
      ${p(esc(payHow), `font-size:14px;color:${MUTED};margin-top:12px;`)}` : ''}
    ${dates.length ? `${h2('Key dates')}<ul style="margin:0;padding-left:18px;">${datesHtml}</ul>` : ''}
    ${p(`Questions? Just reply to this email or call <strong>855-IRISH-LIFE</strong>. We can’t wait to welcome ${to.isStudent ? 'you' : esc(name)} to Ireland!`, 'margin-top:24px;')}
    ${p('— The ILE Team', 'margin-bottom:28px;')}
  </td></tr>
  <tr><td style="background:#f4f8f0;padding:16px 32px;font-size:12px;color:${MUTED};">Irish Life Experience · 855-IRISH-LIFE · <a href="mailto:info@irishlifeexperience.com" style="color:${GREEN};">info@irishlifeexperience.com</a></td></tr>
</table></td></tr></table></body></html>`

  return { subject, text, html }
}
