import { NextRequest, NextResponse } from 'next/server'
import { SECTIONS, FIELDS, validate, type Answers } from '@/lib/forms/application'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Applications hold minors' personal details, so nothing is written to disk
// (unlike /api/lead). Each one is emailed to the team through SendGrid, as the
// old site did, and the student's contact details go to HubSpot.
//
// Server environment:
//   SENDGRID_API_KEY               SendGrid key (already authenticates the domain)
//   APPLY_TO                       extra comma-separated recipients, added to ALWAYS_TO
//   INQUIRY_FROM                   sender, default website@irishlifeexperience.com
//   HUBSPOT_PORTAL_ID              shared with /api/lead
//   HUBSPOT_APPLICATION_FORM_GUID  a HubSpot form with the contact fields below

const MAX_BODY_BYTES = 64 * 1024
// Every application always goes to these addresses, whatever APPLY_TO says.
const ALWAYS_TO = ['tharrison@irishlifeexperience.com', 'gbarrera@gobluetours.com']
const RECIPIENTS = [...new Set([...ALWAYS_TO, ...(process.env.APPLY_TO ?? '').split(',')].map((s) => s.trim().toLowerCase()).filter(Boolean))]
const FROM = process.env.INQUIRY_FROM ?? 'website@irishlifeexperience.com'
const SG_KEY = process.env.SENDGRID_API_KEY
const HS_TOKEN = process.env.HUBSPOT_PRIVATE_TOKEN
const HS_PORTAL_ID = process.env.HUBSPOT_PORTAL_ID
const HS_FORM_GUID = process.env.HUBSPOT_APPLICATION_FORM_GUID

/** Crude per-instance rate limit — enough to stop casual form spam. */
const hits = new Map<string, { n: number; reset: number }>()
function rateLimited(ip: string) {
  const now = Date.now()
  const rec = hits.get(ip)
  if (!rec || now > rec.reset) { hits.set(ip, { n: 1, reset: now + 10 * 60_000 }); return false }
  rec.n += 1
  return rec.n > 5
}

function emailText(a: Answers): string {
  const out: string[] = [`ILE application — ${a.firstName} ${a.lastName}`, `Submitted ${new Date().toISOString()}`]
  for (const s of SECTIONS) {
    out.push('', `== ${s.title.toUpperCase()} ==`)
    for (const f of s.fields) {
      const v = a[f.name]
      if (!v) continue
      out.push(f.type === 'textarea' ? `\n${f.label}\n${v}` : `${f.label}: ${v}`)
    }
  }
  return out.join('\n')
}

async function sendEmail(a: Answers): Promise<boolean> {
  if (!SG_KEY || !RECIPIENTS.length) return false
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${SG_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: RECIPIENTS.map((email) => ({ email })) }],
      from: { email: FROM, name: 'ILE Website' },
      reply_to: { email: a.email, name: `${a.firstName} ${a.lastName}` },
      subject: `New ILE application — ${a.firstName} ${a.lastName} (grade ${a.currentGrade})`,
      content: [{ type: 'text/plain', value: emailText(a) }],
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`sendgrid ${res.status} ${(await res.text()).slice(0, 300)}`)
  return true
}

async function sendHubspot(a: Answers, req: NextRequest): Promise<boolean> {
  if (!HS_PORTAL_ID || !HS_FORM_GUID) return false
  const fields = FIELDS.filter((f) => f.hubspot && a[f.name]).map((f) => ({ name: f.hubspot!, value: a[f.name] }))
  fields.push({ name: 'message', value: `ILE application: grade ${a.currentGrade}, ${a.school}. Guardian: ${a.guardian1FirstName} ${a.guardian1LastName} (${a.guardian1Email}, ${a.guardian1Phone}). Heard about ILE: ${a.heardAbout}.` })
  const res = await fetch(`https://api.hsforms.com/submissions/v3/integration/${HS_TOKEN ? 'secure/' : ''}submit/${HS_PORTAL_ID}/${HS_FORM_GUID}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(HS_TOKEN && { Authorization: `Bearer ${HS_TOKEN}` }) },
    body: JSON.stringify({
      fields,
      context: { pageUri: 'https://irishlifeexperience.com/apply/', pageName: 'ILE Application', ...(req.cookies.get('hubspotutk') && { hutk: req.cookies.get('hubspotutk')!.value }) },
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`hubspot ${res.status} ${(await res.text()).slice(0, 300)}`)
  return true
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (rateLimited(ip)) return NextResponse.json({ error: 'Too many submissions. Please wait a few minutes and try again.' }, { status: 429 })

  let body: Record<string, unknown>
  try { body = (await req.json()) as Record<string, unknown> } catch { return NextResponse.json({ error: 'invalid-json' }, { status: 400 }) }

  // Honeypot: accept silently so bots learn nothing, deliver nothing.
  if (typeof body.company === 'string' && body.company.trim()) return NextResponse.json({ ok: true })

  const v = validate(body)
  if (!v.ok) return NextResponse.json({ error: 'invalid-fields', invalid: v.invalid }, { status: 400 })

  const [mail, hs] = await Promise.allSettled([sendEmail(v.answers), sendHubspot(v.answers, req)])
  // Log outcomes only — never the applicant's details.
  console.error('[apply]', JSON.stringify({
    ts: new Date().toISOString(),
    email: mail.status === 'fulfilled' ? (mail.value ? 'sent' : 'not-configured') : `failed: ${(mail.reason as Error).message}`,
    hubspot: hs.status === 'fulfilled' ? (hs.value ? 'sent' : 'not-configured') : `failed: ${(hs.reason as Error).message}`,
  }))

  // The email is the team's copy of the application; without it, ask the family to resend.
  if (mail.status === 'fulfilled' && mail.value) return NextResponse.json({ ok: true })
  return NextResponse.json(
    { error: 'We couldn’t submit your application just now. Please try again, or email info@irishlifeexperience.com.' },
    { status: mail.status === 'fulfilled' ? 503 : 502 },
  )
}
