import 'server-only'
import { parts } from '@/lib/program'
import { money, etaDue, officeAddress } from './store'
import type { Enrollment, Trip } from './types'

// The acceptance & welcome email: everything a newly accepted family needs in
// one message: sign-in button, which forms to mail and which to upload, the
// payment schedule, key dates and who to call. Nothing is attached; families
// download the blank forms from their dashboard (see deliverWelcome in actions.ts).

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
  const mailTo = officeAddress(trip)
  const builtinMail = trip.forms.filter((f) => f.returnBy === 'mail')
  const builtinUpload = trip.forms.filter((f) => f.returnBy !== 'mail')
  const online: Step[] = [
    { title: 'Complete Your Forms Online', body: `On ${name}'s dashboard, open Forms and Documents to sign the Participant and Parent Release and fill in the Flight, Medical, and Passport forms. There's also a short form if you'd like High School Credit.` },
    ...builtinUpload.map((f): Step => ({
      title: `${f.title}${f.required ? '' : ' (Optional)'}`,
      body: `${f.description ? `${f.description} ` : ''}Download the form on your dashboard under Forms and Documents, print and complete it, then upload a clear scan or phone photo there.`,
    })),
    { title: 'Passport', body: `Upload a photo of ${name}'s passport photo page. It must be valid for at least six months after we return on ${longDate(trip.returns)}. If ${name} needs a passport, apply now, as it can take several weeks.` },
    { title: 'A Current Headshot', body: `Upload a current head-and-shoulders photo of ${name} on the dashboard, and include a printed copy in the envelope below. It helps our Staff recognize ${name} at the airport.` },
    { title: 'Health Insurance', body: 'Upload proof of international health coverage (Front and back of the card, or the policy letter).' },
    { title: 'UK Electronic Travel Authorization (ETA)', body: `Every US traveler to the UK needs their own ETA (£20 as of December 2026). Apply at gov.uk/eta or in the official UK ETA app once ${name}'s passport is ready; approval usually takes a day but can take up to three working days. It must be approved by ${longDate(etaDue(trip))}, two weeks before departure. Upload the approval on the dashboard.` },
  ]
  const mail: Step[] = [
    { title: 'The $100 Medical Deposit Check', body: `Made payable to "Irish Life Experience." We need the original in our hands.` },
    { title: 'A Printed Headshot', body: `A printed copy of the same head-and-shoulders photo you upload above.` },
    ...builtinMail.map((f): Step => ({
      title: `${f.title}${f.required ? '' : ' (Optional)'}`,
      body: `${f.description ? `${f.description} ` : ''}Download and print the form from your dashboard under Forms and Documents, ${f.notarize ? 'sign it in front of a notary public, ' : 'sign it, '}and include the original paper copy (not a scan or photo).`,
    })),
  ]
  return { online, mail, mailTo }
}

function dashboardList(student: boolean) {
  if (student) return [
    'Check your flights and who to contact.',
    'Count down to departure and see the trip itinerary.',
  ]
  return [
    'Check the flights and who to contact.',
    'Count down to departure and see the trip itinerary.',
    'See the payment schedule and pay online (Affirm, bank account, card, or Klarna) or by check.',
    'Sign the Participant and Parent Release and complete your Flight, Medical, and Passport forms.',
    'Upload the passport photo page, a current headshot, and an insurance card.',
  ]
}

export function buildWelcome(e: Enrollment, trip: Trip, to: WelcomeFor, link: string, opts: { stripe: boolean; attached: string[] }) {
  const name = e.student.firstName
  const year = trip.departs.slice(0, 4)
  const subject = to.isStudent
    ? `You're in! Welcome to the Irish Life Experience ${year}.`
    : `Congratulations, ${name}! Accepted to the Irish Life Experience ${year}.`
  const hello = to.isStudent ? `Hi ${name},` : `Dear ${firstName(to.name) || 'ILE Family'},`
  const intro = to.isStudent
    ? `You're in, ${name}! From ${longDate(trip.departs)} to ${longDate(trip.returns)}, you'll be living, learning, and exploring across Ireland with us. Your parents have the forms and payment details; your dashboard has the countdown and the trip itinerary, so you can start getting excited.`
    : `Welcome to the ILE Family! We're delighted to have ${name} join ${trip.name}, from ${longDate(trip.departs)} to ${longDate(trip.returns)}. Everything you need to get ready is below and on ${name}'s private family dashboard.`
  const need = to.isStudent ? null : whatWeNeed(e, trip)
  const address = officeAddress(trip)
  const payHow = [
    opts.stripe ? 'Pay online from your dashboard (Make a Payment): By credit or debit card (3% card processing fee), or with Affirm, Klarna, or your US bank account (No fee). Or pay' : 'Pay',
    `by check made payable to "Irish Life Experience${address ? `," mailed to ${address.split('\n').map((l) => l.trim()).filter(Boolean).join(', ')}.` : '." Call 855-IRISH-LIFE or e-mail info@irishlifeexperience.com for our mailing address.'}`,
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
    (to.isStudent ? 'ON YOUR DASHBOARD' : `ON ${name.toUpperCase()}'S DASHBOARD`), ...dashboardList(to.isStudent).map((x) => `- ${x}`), 'The packing list is on our website: See Before You Go (irishlifeexperience.com/students/packing).', '',
    ...(need ? ['WHAT WE NEED FROM YOU (ONLINE)', ...need.online.flatMap((s, i) => [`${i + 1}. ${s.title}`, `   ${s.body}`]), ''] : []),
    ...(need ? ['MAIL TO THE ILE OFFICE (ALL IN ONE ENVELOPE)', ...need.mail.map((m) => `- ${m.title}: ${m.body}`), `Mail to: ${need.mailTo.replace(/\n/g, ', ')}`, ''] : []),
    ...(!to.isStudent ? ['PAYMENT SCHEDULE', `Program price: ${money(e.price)}`, ...e.schedule.map((s) => `- ${s.label}: ${money(s.amount)}, due ${longDate(s.due)}`), payHow, ''] : []),
    ...(dates.length ? ['KEY DATES', ...dates.map((d) => `- ${longDate(d.date)}: ${d.label}`), ''] : []),
    'Questions? Reply to this e-mail or call 855-IRISH-LIFE. We can’t wait to welcome ' + (to.isStudent ? 'you' : name) + ' to Ireland!',
    '', '-The ILE Team · info@irishlifeexperience.com · irishlifeexperience.com',
  ].join('\n')

  // ── HTML ──
  const p = (t: string, style = '') => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:${INK};${style}">${t}</p>`
  // One section header for the whole e-mail: a short tick in a brand color, then
  // a Forest Green title. The palette still shows through the ticks, but every
  // section reads as one family instead of a row of differently colored headings.
  const head = (t: string, accent: string) => `<div style="margin:30px 0 14px;"><span style="display:inline-block;width:24px;height:3px;border-radius:2px;background:${accent};vertical-align:middle;margin-right:10px;">&nbsp;</span><span style="font-size:17px;font-weight:700;color:${GREEN};vertical-align:middle;">${esc(t)}</span></div>`
  // Dashboard checklist with green ticks, so it reads as what's waiting for them.
  const tickList = (items: string[]) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 6px;">${items.map((x) => `<tr><td style="vertical-align:top;color:${LEAF};font-weight:700;font-size:15px;line-height:1.6;padding:0 10px 7px 0;">&#10003;</td><td style="vertical-align:top;font-size:14px;line-height:1.6;color:${INK};padding:0 0 7px;">${esc(x)}</td></tr>`).join('')}</table>`
  // Step numbers rotate through the palette; light accents get a Forest Green numeral for contrast.
  const dotBg = [SEA, BLUE, PURPLE, LEAF, LAVENDER]
  const dotFg = [GREEN, '#ffffff', '#ffffff', GREEN, GREEN]
  const stepsHtml = (need?.online ?? []).map((s, i) => `
    <tr><td style="vertical-align:top;padding:0 14px 18px 0;width:30px;">
      <div style="width:28px;height:28px;border-radius:14px;background:${dotBg[i % dotBg.length]};color:${dotFg[i % dotFg.length]};font-weight:700;font-size:14px;line-height:28px;text-align:center;">${i + 1}</div>
    </td><td style="vertical-align:top;padding:0 0 18px;border-bottom:1px solid #eef2ec;">
      <div style="font-size:15px;font-weight:700;color:${INK};margin:3px 0 4px;">${esc(s.title)}</div>
      <div style="font-size:14px;line-height:1.55;color:${MUTED};">${esc(s.body)}</div>
    </td></tr>`).join('')
  // Mail group: everything that goes to the office, in one envelope, with the address once.
  const mailHtml = need ? `${head('Mail to the ILE Office', PURPLE)}${p('Send these together in one envelope:', `font-size:14px;color:${MUTED};margin-bottom:10px;`)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${need.mail.map((m) => `<tr><td style="vertical-align:top;color:${PURPLE};font-weight:700;font-size:14px;line-height:1.55;padding:0 10px 10px 0;">&bull;</td><td style="vertical-align:top;font-size:14px;line-height:1.55;color:${INK};padding:0 0 10px;"><strong>${esc(m.title)}:</strong> ${esc(m.body)}</td></tr>`).join('')}</table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:4px;"><tr><td style="padding:14px 16px;background:#f4f8f0;border-left:4px solid ${PURPLE};border-radius:0 8px 8px 0;font-size:14px;line-height:1.55;color:${INK};"><strong style="color:${GREEN};">Mail Everything To:</strong><br>${esc(need.mailTo).replace(/\n/g, '<br>')}</td></tr></table>` : ''
  const schedHtml = e.schedule.map((s, i) => {
    const bg = i % 2 ? '#f7faf5' : '#ffffff'
    return `
    <tr><td style="padding:11px 16px;font-size:14px;color:${INK};background:${bg};">${esc(s.label)}</td>
    <td style="padding:11px 16px;font-size:14px;color:${MUTED};background:${bg};white-space:nowrap;">Due ${esc(longDate(s.due))}</td>
    <td style="padding:11px 16px;font-size:14px;color:${INK};text-align:right;font-weight:700;background:${bg};white-space:nowrap;">${esc(money(s.amount))}</td></tr>`
  }).join('')
  const schedTable = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e0e8dc;border-radius:10px;border-collapse:separate;overflow:hidden;">
    <tr>
      <th align="left" style="padding:10px 16px;background:${GREEN};color:#ffffff;font-size:11px;letter-spacing:1px;text-transform:uppercase;font-weight:700;">Installment</th>
      <th align="left" style="padding:10px 16px;background:${GREEN};color:#ffffff;font-size:11px;letter-spacing:1px;text-transform:uppercase;font-weight:700;">Due</th>
      <th align="right" style="padding:10px 16px;background:${GREEN};color:#ffffff;font-size:11px;letter-spacing:1px;text-transform:uppercase;font-weight:700;">Amount</th>
    </tr>${schedHtml}
    <tr>
      <td colspan="2" style="padding:12px 16px;background:#eef7e6;border-top:1px solid #e0e8dc;font-size:14px;font-weight:700;color:${GREEN};">Program Price</td>
      <td style="padding:12px 16px;background:#eef7e6;border-top:1px solid #e0e8dc;font-size:15px;font-weight:700;color:${GREEN};text-align:right;">${esc(money(e.price))}</td>
    </tr>
  </table>`
  const datesHtml = dates.map((d) => `<tr><td style="vertical-align:top;padding:0 0 12px;"><div style="padding-left:16px;border-left:2px solid ${LEAF};"><div style="font-size:14px;font-weight:700;color:${GREEN};">${esc(longDate(d.date))}</div><div style="font-size:14px;color:${MUTED};">${esc(d.label)}</div></div></td></tr>`).join('')

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Permanent+Marker&display=swap" rel="stylesheet"></head><body style="margin:0;padding:0;background:#eef2ec;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2ec;padding:28px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dce6d6;font-family:Helvetica,Arial,sans-serif;">
  <tr><td style="height:5px;background:${LEAF};font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td style="background:${GREEN};padding:38px 32px;text-align:center;">
    <div style="color:#ffffff;font-size:12px;letter-spacing:4px;font-weight:700;text-transform:uppercase;">Irish Life Experience ${esc(year)}</div>
    <div style="width:44px;height:2px;background:${LEAF};margin:16px auto;font-size:0;line-height:0;">&nbsp;</div>
    <div style="color:${LEAF};font-size:38px;font-weight:700;line-height:1.15;font-family:'Permanent Marker',Helvetica,Arial,sans-serif;">Congratulations, ${esc(name)}!</div>
  </td></tr>
  <tr><td style="padding:30px 32px 8px;">
    ${p(esc(hello))}
    ${p(esc(intro))}
    <div style="text-align:center;margin:26px 0 10px;"><a href="${esc(link)}" style="display:inline-block;background:${GREEN};color:#fff;font-weight:700;font-size:16px;text-decoration:none;padding:15px 34px;border-radius:999px;letter-spacing:.3px;">Open ${to.isStudent ? 'Your' : `${esc(name)}’s`} Dashboard</a></div>
    ${p(esc(signInNote), `font-size:13px;color:${MUTED};text-align:center;`)}
    ${head(to.isStudent ? 'On Your Dashboard' : `On ${name}’s Dashboard`, SEA)}
    ${tickList(dashboardList(to.isStudent))}
    ${p(`The packing list is on our website: See <a href="https://irishlifeexperience.com/students/packing/" style="color:${GREEN};text-decoration:underline;">Before You Go</a>.`, 'font-size:14px;')}
    ${need ? `${head('What We Need from You', BLUE)}${p('Complete these on the dashboard.', `font-size:14px;color:${MUTED};margin-bottom:14px;`)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${stepsHtml}</table>${mailHtml}` : ''}
    ${!to.isStudent ? `${head('Payment Schedule', LEAF)}${schedTable}${p(esc(payHow), `font-size:14px;color:${MUTED};margin-top:14px;`)}` : ''}
    ${dates.length ? `${head('Key Dates', to.isStudent ? BLUE : PURPLE)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${datesHtml}</table>` : ''}
    ${p(`Questions? Just reply to this e-mail or call <strong>855-IRISH-LIFE</strong>. We can’t wait to welcome ${to.isStudent ? 'you' : esc(name)} to Ireland!`, 'margin-top:26px;')}
    ${p('-The ILE Team', `margin-bottom:28px;color:${MUTED};`)}
  </td></tr>
  <tr><td style="height:5px;background:${LEAF};font-size:0;line-height:0;">&nbsp;</td></tr>
  <tr><td style="background:${GREEN};padding:18px 32px;font-size:12px;line-height:1.6;color:#cfe8d9;text-align:center;">Irish Life Experience · 855-IRISH-LIFE · <a href="mailto:info@irishlifeexperience.com" style="color:${GOLD};text-decoration:none;">info@irishlifeexperience.com</a></td></tr>
</table></td></tr></table></body></html>`

  return { subject, text, html }
}
