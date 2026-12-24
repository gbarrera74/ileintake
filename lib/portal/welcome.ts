import 'server-only'
import { parts } from '@/lib/program'
import { money, etaDue } from './store'
import type { Enrollment, Trip } from './types'

// The acceptance & welcome email: everything a newly accepted family needs in
// one message: sign-in button, which forms to mail and which to upload, the
// payment schedule, key dates and who to call. The blank forms ride along as
// attachments (see sendWelcome in actions.ts).

export type WelcomeFor = { name: string; email: string; isStudent: boolean }

const longDate = (iso: string) => { const p = parts(iso); return `${p.month} ${p.day}, ${p.year}` }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? ''

const GREEN = '#07583D'   // Forest Green
const LEAF = '#70C52E'    // Lively Green
const GOLD = '#92D557'
const SEA = '#11A9A5'     // Sea Green
const BLUE = '#124B79'    // Deep Blue
const PURPLE = '#B02B8B'  // Purple Haze
const LAVENDER = '#B9A3D0' // Soft Heather Lavender
const INK = '#07583D'    // Forest Green, matching the site body text (--ile-ink)
const MUTED = '#4f6b5e'  // muted Forest Green for secondary text

type Step = { title: string; body: string }

// What a newly accepted family needs to do, split into one online group and one
// mail group so everything that goes to the office travels in a single envelope.
function whatWeNeed(e: Enrollment, trip: Trip) {
  const name = e.student.firstName
  const address = trip.mailingAddress?.trim()
  const mailTo = address || 'Call 855-IRISH-LIFE or e-mail info@irishlifeexperience.com for our mailing address.'
  const builtinMail = trip.forms.filter((f) => f.returnBy === 'mail')
  const builtinUpload = trip.forms.filter((f) => f.returnBy !== 'mail')
  const online: Step[] = [
    { title: 'Complete Your Forms Online', body: `On ${name}'s dashboard, open Forms and Documents to sign the Participant and Parent Release and fill in the Flight, Medical, and Passport forms. There's also a short form if you'd like High School Credit.` },
    ...builtinUpload.map((f): Step => ({
      title: `${f.title}${f.required ? '' : ' (Optional)'}`,
      body: `${f.description ? `${f.description} ` : ''}Print the attached form, complete it, then upload a clear scan or phone photo on your dashboard under Forms and Documents.`,
    })),
    { title: 'Passport', body: `Upload a photo of ${name}'s passport photo page. It must be valid for at least six months after we return on ${longDate(trip.returns)}. If ${name} needs a passport, apply now, as it can take several weeks.` },
    { title: 'A Current Headshot', body: `Upload a current head-and-shoulders photo of ${name} on the dashboard, and include a printed copy in the envelope below. It helps our Staff recognize ${name} at the airport.` },
    { title: 'Health Insurance', body: 'Upload proof of international health coverage (Front and back of the card, or the policy letter).' },
    { title: 'UK Electronic Travel Authorization (ETA)', body: `Every US traveler to the UK needs their own ETA (£20 as of December 2026). Apply at gov.uk/eta or in the official UK ETA app once ${name}'s passport is ready; approval usually takes a day but can take up to three working days. It must be approved by ${longDate(etaDue(trip))}, two weeks before departure. Upload the approval on the dashboard.` },
  ]
  const mail: Step[] = [
    { title: 'The $100 medical deposit check', body: `Made payable to "Irish Life Experience." We need the original in our hands.` },
    { title: 'A printed headshot', body: `A printed copy of the same head-and-shoulders photo you upload above.` },
    ...builtinMail.map((f): Step => ({
      title: `${f.title}${f.required ? '' : ' (Optional)'}`,
      body: `${f.description ? `${f.description} ` : ''}Print the attached form, ${f.notarize ? 'sign it in front of a notary public, ' : 'sign it, '}and include the original paper copy (not a scan or photo).`,
    })),
  ]
  return { online, mail, mailTo }
}

function dashboardList(student: boolean) {
  if (student) return [
    'Count down to departure and see the trip itinerary.',
    'Check your flights and who to contact.',
  ]
  return [
    'Count down to departure and see the trip itinerary.',
    'Sign the Participant and Parent Release and complete your Flight, Medical, and Passport forms.',
    'Upload the passport photo page, a current headshot, and an insurance card.',
    'See the payment schedule and pay online (Card, Klarna, Affirm, or bank account) or by check.',
    'Check the flights and who to contact.',
  ]
}

export function buildWelcome(e: Enrollment, trip: Trip, to: WelcomeFor, link: string, opts: { stripe: boolean; attached: string[] }) {
  const name = e.student.firstName
  const year = trip.departs.slice(0, 4)
  const subject = to.isStudent
    ? `You're in! Welcome to the Irish Life Experience ${year}`
    : `Congratulations, ${name}! Accepted to the Irish Life Experience ${year}`
  const hello = to.isStudent ? `Hi ${name},` : `Dear ${firstName(to.name) || 'ILE Family'},`
  const intro = to.isStudent
    ? `You're in, ${name}! From ${longDate(trip.departs)} to ${longDate(trip.returns)}, you'll be living, learning, and exploring across Ireland with us. Your parents have the forms and payment details; your dashboard has the countdown and the trip itinerary, so you can start getting excited.`
    : `Welcome to the ILE Family! We're delighted to have ${name} join ${trip.name}, from ${longDate(trip.departs)} to ${longDate(trip.returns)}. Everything you need to get ready is below and on ${name}'s private family dashboard.`
  const need = to.isStudent ? null : whatWeNeed(e, trip)
  const address = trip.mailingAddress?.trim()
  const payHow = [
    opts.stripe ? 'Pay online from your dashboard (Make a Payment): By credit or debit card (3% card processing fee), or with Klarna, Affirm, or your US bank account (No fee). Or pay' : 'Pay',
    `by check made payable to "Irish Life Experience${address ? `", mailed to ${address.split('\n').map((l) => l.trim()).filter(Boolean).join(', ')}.` : '." Call 855-IRISH-LIFE or e-mail info@irishlifeexperience.com for our mailing address.'}`,
    'Payments show on your dashboard as soon as we receive them.',
  ].join(' ')
  // Upcoming dates only, minus application deadlines (meaningless to a family that's already
  // accepted). Students also skip the payment dates, since parents handle payment.
  const dates = trip.importantDates.filter((d) => d.date >= new Date().toISOString().slice(0, 10)
    && !/application/i.test(d.label)
    && !(to.isStudent && /\b(pay|payment|balance|deposit|installment)\b/i.test(d.label)))
  const signInNote = `This button signs you straight in and works once within 3 days. After that, sign in any time at portal.irishlifeexperience.com with ${to.email}.`

  // ── Plain text ──
  const text = [
    `CONGRATULATIONS, ${name.toUpperCase()}!`, '', hello, '', intro, '',
    `OPEN ${to.isStudent ? 'YOUR' : `${name.toUpperCase()}'S`} DASHBOARD`, link, signInNote, '',
    (to.isStudent ? 'ON YOUR DASHBOARD' : `ON ${name.toUpperCase()}'S DASHBOARD`), ...dashboardList(to.isStudent).map((x) => `- ${x}`), 'The packing list is on our website: Go to Students, then Before You Go (irishlifeexperience.com/students).', '',
    ...(need ? ['WHAT WE NEED FROM YOU (ONLINE)', ...need.online.flatMap((s, i) => [`${i + 1}. ${s.title}`, `   ${s.body}`]), ''] : []),
    ...(need ? ['MAIL TO THE ILE OFFICE (ALL IN ONE ENVELOPE)', ...need.mail.map((m) => `- ${m.title}: ${m.body}`), `Mail to: ${need.mailTo.replace(/\n/g, ', ')}`, ''] : []),
    ...(!to.isStudent && opts.attached.length ? [`Attached: ${opts.attached.join(', ')}. The blank forms are also on your dashboard.`, ''] : []),
    ...(!to.isStudent ? ['PAYMENT SCHEDULE', `Program price: ${money(e.price)}`, ...e.schedule.map((s) => `- ${s.label}: ${money(s.amount)}, due ${longDate(s.due)}`), payHow, ''] : []),
    ...(dates.length ? ['KEY DATES', ...dates.map((d) => `- ${longDate(d.date)}: ${d.label}`), ''] : []),
    'Questions? Reply to this e-mail or call 855-IRISH-LIFE. We can’t wait to welcome ' + (to.isStudent ? 'you' : name) + ' to Ireland!',
    '', '-The ILE Team · info@irishlifeexperience.com · irishlifeexperience.com',
  ].join('\n')

  // ── HTML ──
  const h2 = (t: string, c: string = GREEN) => `<h2 style="margin:28px 0 10px;font-size:17px;color:${c};">${esc(t)}</h2>`
  const p = (t: string, style = '') => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${INK};${style}">${t}</p>`
  // Step numbers rotate through the palette; light accents get a Forest Green numeral for contrast.
  const dotBg = [SEA, BLUE, PURPLE, LEAF, LAVENDER]
  const dotFg = [GREEN, '#ffffff', '#ffffff', GREEN, GREEN]
  const stepsHtml = (need?.online ?? []).map((s, i) => `
    <tr><td style="vertical-align:top;padding:0 12px 16px 0;width:28px;">
      <div style="width:26px;height:26px;border-radius:13px;background:${dotBg[i % dotBg.length]};color:${dotFg[i % dotFg.length]};font-weight:700;font-size:14px;line-height:26px;text-align:center;">${i + 1}</div>
    </td><td style="vertical-align:top;padding:0 0 16px;">
      <div style="font-size:15px;font-weight:700;color:${INK};margin:2px 0 4px;">${esc(s.title)}</div>
      <div style="font-size:14px;line-height:1.55;color:${MUTED};">${esc(s.body)}</div>
    </td></tr>`).join('')
  // Mail group: everything that goes to the office, in one envelope, with the address once.
  const mailHtml = need ? `${h2('Mail to the ILE Office', PURPLE)}${p('Send these together in one envelope:', 'font-size:14px;color:' + MUTED + ';margin-bottom:8px;')}<ul style="margin:0 0 12px;padding-left:18px;font-size:14px;line-height:1.55;color:${INK};">${need.mail.map((m) => `<li style="margin:0 0 8px;"><strong>${esc(m.title)}:</strong> ${esc(m.body)}</li>`).join('')}</ul><div style="padding:10px 12px;background:#f4f8f0;border-left:3px solid ${PURPLE};font-size:14px;line-height:1.5;color:${INK};"><strong>Mail everything to:</strong><br>${esc(need.mailTo).replace(/\n/g, '<br>')}</div>` : ''
  const schedHtml = e.schedule.map((s) => `
    <tr><td style="padding:8px 0;border-bottom:1px solid #e6ebe4;font-size:14px;color:${INK};">${esc(s.label)}</td>
    <td style="padding:8px 0;border-bottom:1px solid #e6ebe4;font-size:14px;color:${MUTED};">Due ${esc(longDate(s.due))}</td>
    <td style="padding:8px 0;border-bottom:1px solid #e6ebe4;font-size:14px;color:${INK};text-align:right;font-weight:700;">${esc(money(s.amount))}</td></tr>`).join('')
  const datesHtml = dates.map((d) => `<li style="margin:0 0 6px;font-size:14px;color:${INK};"><strong>${esc(longDate(d.date))}</strong>: ${esc(d.label)}</li>`).join('')

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#eef2ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ec;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:3px solid ${LEAF};font-family:Helvetica,Arial,sans-serif;">
  <tr><td style="background:${GREEN};padding:28px 32px;">
    <div style="color:${GOLD};font-size:12px;letter-spacing:3px;font-weight:700;">IRISH LIFE EXPERIENCE ${esc(year)}</div>
    <div style="color:#ffffff;font-size:26px;font-weight:700;line-height:1.25;margin-top:8px;">Congratulations, ${esc(name)}!</div>
  </td></tr>
  <tr><td style="padding:28px 32px 8px;">
    ${p(esc(hello))}
    ${p(esc(intro))}
    <div style="margin:22px 0 8px;"><a href="${esc(link)}" style="display:inline-block;background:${GREEN};color:#fff;font-weight:700;font-size:16px;text-decoration:none;padding:14px 26px;border-radius:999px;">Open ${to.isStudent ? 'Your' : `${esc(name)}’s`} Dashboard</a></div>
    ${p(esc(signInNote), `font-size:13px;color:${MUTED};`)}
    ${h2(to.isStudent ? 'On Your Dashboard' : `On ${name}’s Dashboard`, SEA)}<ul style="margin:0 0 4px;padding-left:18px;font-size:14px;line-height:1.7;color:${INK};">${dashboardList(to.isStudent).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    ${p(`The packing list is on our website: Go to <a href="https://irishlifeexperience.com/students/" style="color:${GREEN};text-decoration:underline;">Students</a>, then Before You Go.`, 'font-size:14px;')}
    ${need ? `${p("Here's what we need from you.", 'font-weight:700;margin-top:24px;')}${h2('Complete Online', BLUE)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${stepsHtml}</table>${mailHtml}` : ''}
    ${!to.isStudent && opts.attached.length ? p(`<strong>Attached:</strong> ${esc(opts.attached.join(', '))}. The blank forms are also on your dashboard.`, 'font-size:14px;') : ''}
    ${!to.isStudent ? `${h2('Payment Schedule', GREEN)}
      ${p(`Program price: <strong>${esc(money(e.price))}</strong>`, 'font-size:14px;')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${schedHtml}</table>
      ${p(esc(payHow), `font-size:14px;color:${MUTED};margin-top:12px;`)}` : ''}
    ${dates.length ? `${h2('Key Dates', to.isStudent ? BLUE : SEA)}<ul style="margin:0;padding-left:18px;">${datesHtml}</ul>` : ''}
    ${p(`Questions? Just reply to this e-mail or call <strong>855-IRISH-LIFE</strong>. We can’t wait to welcome ${to.isStudent ? 'you' : esc(name)} to Ireland!`, 'margin-top:24px;')}
    ${p('-The ILE Team', 'margin-bottom:28px;')}
  </td></tr>
  <tr><td style="background:#f4f8f0;padding:16px 32px;font-size:12px;color:${MUTED};">Irish Life Experience · 855-IRISH-LIFE · <a href="mailto:info@irishlifeexperience.com" style="color:${GREEN};">info@irishlifeexperience.com</a></td></tr>
</table></td></tr></table></body></html>`

  return { subject, text, html }
}
