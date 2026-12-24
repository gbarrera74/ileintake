import { NextRequest, NextResponse } from 'next/server'
import { SECTIONS, validate, type Answers } from '@/lib/forms/application'
import { IS_PRODUCTION, PORTAL_ORIGIN } from '@/lib/seo/site'
import { saveApplication } from '@/lib/portal/intake'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Each application is saved to the Staff dashboard (Applications tab) as an
// applicant, in the portal's encrypted data store, where staff approve it or not.
// It's also emailed to the Team through SendGrid with a link to review it, and the
// student's contact details go to HubSpot. Nothing is written anywhere else.
//
// Server environment:
//   SENDGRID_API_KEY               SendGrid key (already authenticates the domain)
//   APPLY_TO                       extra comma-separated recipients, added to ALWAYS_TO
//   INQUIRY_FROM                   sender, default website@irishlifeexperience.com
//   HUBSPOT_PORTAL_ID              shared with /api/lead (default on the live site: 20930077)
//   HUBSPOT_APPLICATION_FORM_GUID  overrides the application form GUID below

const MAX_BODY_BYTES = 64 * 1024
// The form is on irishlifeexperience.com/apply but this app answers at
// portal.irishlifeexperience.com, so the browser needs CORS to post here. Cookies
// are allowed through so HubSpot's tracking cookie still reaches sendHubspot.
const FORM_ORIGINS = new Set(['https://irishlifeexperience.com', 'https://www.irishlifeexperience.com'])

function withCors(req: NextRequest, res: NextResponse): NextResponse {
  const origin = req.headers.get('origin')
  res.headers.append('Vary', 'Origin')
  if (origin && FORM_ORIGINS.has(origin)) {
    res.headers.set('Access-Control-Allow-Origin', origin)
    res.headers.set('Access-Control-Allow-Credentials', 'true')
  }
  return res
}

export function OPTIONS(req: NextRequest) {
  return withCors(req, new NextResponse(null, {
    status: 204,
    headers: { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' },
  }))
}
// Every application always goes to these addresses, whatever APPLY_TO says.
const ALWAYS_TO = ['tharrison@irishlifeexperience.com', 'gbarrera@gobluetours.com']
const RECIPIENTS = [...new Set([...ALWAYS_TO, ...(process.env.APPLY_TO ?? '').split(',')].map((s) => s.trim().toLowerCase()).filter(Boolean))]
const FROM = process.env.INQUIRY_FROM ?? 'website@irishlifeexperience.com'
const SG_KEY = process.env.SENDGRID_API_KEY
const HS_TOKEN = process.env.HUBSPOT_PRIVATE_TOKEN
// The portal ID and form GUID are public (they appear in any HubSpot embed code),
// so the live site uses them by default; dev servers and preview tunnels don't,
// so test submissions never reach the CRM. Env vars override either way.
const LIVE = process.env.NODE_ENV === 'production' && IS_PRODUCTION
const HS_PORTAL_ID = process.env.HUBSPOT_PORTAL_ID || (LIVE ? '20930077' : undefined)
// "Website - ILE Application (irishlifeexperience.com)" in HubSpot → Marketing → Forms
const HS_FORM_GUID = process.env.HUBSPOT_APPLICATION_FORM_GUID || (LIVE ? '04852e6e-c316-4ff2-9b38-ff7dbe8c8c18' : undefined)

/** Crude per-instance rate limit — enough to stop casual form spam. */
const hits = new Map<string, { n: number; reset: number }>()
function rateLimited(ip: string) {
  const now = Date.now()
  const rec = hits.get(ip)
  if (!rec || now > rec.reset) { hits.set(ip, { n: 1, reset: now + 10 * 60_000 }); return false }
  rec.n += 1
  return rec.n > 5
}

function emailText(a: Answers, reviewUrl?: string): string {
  const out: string[] = [`ILE application — ${a.firstName} ${a.lastName}`, `Submitted ${new Date().toISOString()}`]
  if (reviewUrl) out.push('', `Review it and approve (or not) in the Staff dashboard: ${reviewUrl}`)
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

async function sendEmail(a: Answers, reviewUrl?: string): Promise<boolean> {
  if (!SG_KEY || !RECIPIENTS.length) return false
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${SG_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: RECIPIENTS.map((email) => ({ email })) }],
      from: { email: FROM, name: 'ILE Website' },
      reply_to: { email: a.email, name: `${a.firstName} ${a.lastName}` },
      subject: `New ILE application — ${a.firstName} ${a.lastName} (grade ${a.currentGrade})`,
      content: [{ type: 'text/plain', value: emailText(a, reviewUrl) }],
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`sendgrid ${res.status} ${(await res.text()).slice(0, 300)}`)
  return true
}

type HsField = { name: string; value: string }

async function submitHubspot(fields: HsField[], hutk: string | undefined) {
  const res = await fetch(`https://api.hsforms.com/submissions/v3/integration/${HS_TOKEN ? 'secure/' : ''}submit/${HS_PORTAL_ID}/${HS_FORM_GUID}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(HS_TOKEN && { Authorization: `Bearer ${HS_TOKEN}` }) },
    body: JSON.stringify({
      fields: fields.filter((f) => f.value),
      context: { pageUri: 'https://irishlifeexperience.com/apply/', pageName: 'ILE Application', ...(hutk && { hutk }) },
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`)
}

// The application is submitted to the HubSpot form twice: once as the student
// and once as Guardian #1. HubSpot matches each submission to an existing
// contact by email (or creates one), so a family that already requested info,
// under either address, gets the application on the contact they already have.
// Both submissions carry the full application in `message`.
async function sendHubspot(a: Answers, req: NextRequest): Promise<boolean> {
  if (!HS_PORTAL_ID || !HS_FORM_GUID) return false
  const message = emailText(a)
  const home: HsField[] = [
    { name: 'address', value: a.address }, { name: 'city', value: a.city },
    { name: 'state', value: a.state }, { name: 'zip', value: a.zip },
  ]
  const student: HsField[] = [
    { name: 'email', value: a.email }, { name: 'firstname', value: a.firstName }, { name: 'lastname', value: a.lastName },
    { name: 'phone', value: a.cellPhone }, { name: 'school', value: a.school }, ...home, { name: 'message', value: message },
  ]
  const guardian: HsField[] = [
    { name: 'email', value: a.guardian1Email }, { name: 'firstname', value: a.guardian1FirstName }, { name: 'lastname', value: a.guardian1LastName },
    { name: 'phone', value: a.guardian1Phone }, ...home, { name: 'message', value: message },
  ]
  // The browser cookie goes with the guardian's submission only: parents are the
  // ones who usually requested info from this browser, and sending it with both
  // would tie the visitor's history to whichever contact HubSpot saw last.
  const hutk = req.cookies.get('hubspotutk')?.value
  const sameEmail = a.guardian1Email.toLowerCase() === a.email.toLowerCase()
  const results = await Promise.allSettled([
    submitHubspot(student, sameEmail ? hutk : undefined),
    ...(sameEmail ? [] : [submitHubspot(guardian, hutk)]),
  ])
  const failed = results.flatMap((r, i) => (r.status === 'rejected' ? [`${i === 0 ? 'student' : 'guardian'}: ${(r.reason as Error).message}`] : []))
  if (failed.length) throw new Error(failed.join('; '))
  return true
}

export async function POST(req: NextRequest) {
  return withCors(req, await handle(req))
}

async function handle(req: NextRequest): Promise<NextResponse> {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (rateLimited(ip)) return NextResponse.json({ error: 'Too many submissions. Please wait a few minutes and try again.' }, { status: 429 })

  let body: Record<string, unknown>
  try { body = (await req.json()) as Record<string, unknown> } catch { return NextResponse.json({ error: 'invalid-json' }, { status: 400 }) }

  // Honeypot: accept silently so bots learn nothing, deliver nothing.
  if (typeof body.company === 'string' && body.company.trim()) {
    console.error('[apply] honeypot filled, dropped', new Date().toISOString())
    return NextResponse.json({ ok: true })
  }

  const v = validate(body)
  if (!v.ok) return NextResponse.json({ error: 'invalid-fields', invalid: v.invalid }, { status: 400 })

  // Save to the Staff dashboard first, so the email can link straight to it.
  let reviewUrl: string | undefined
  let saved = false
  try {
    const id = await saveApplication(v.answers)
    const origin = process.env.NODE_ENV === 'production' ? PORTAL_ORIGIN : req.nextUrl.origin
    reviewUrl = `${origin}/staff/applications/${id}/`
    saved = true
  } catch (e) {
    console.error('[apply] dashboard save failed', (e as Error).message)
  }

  const [mail, hs] = await Promise.allSettled([sendEmail(v.answers, reviewUrl), sendHubspot(v.answers, req)])
  // Log outcomes only — never the applicant's details.
  console.error('[apply]', JSON.stringify({
    ts: new Date().toISOString(),
    dashboard: saved ? 'saved' : 'failed',
    email: mail.status === 'fulfilled' ? (mail.value ? 'sent' : 'not-configured') : `failed: ${(mail.reason as Error).message}`,
    hubspot: hs.status === 'fulfilled' ? (hs.value ? 'sent' : 'not-configured') : `failed: ${(hs.reason as Error).message}`,
  }))

  // The dashboard record and the email are each a full copy; if neither worked, ask the family to resend.
  if (saved || (mail.status === 'fulfilled' && mail.value)) return NextResponse.json({ ok: true })
  return NextResponse.json(
    { error: 'We couldn’t submit your application just now. Please try again, or email info@irishlifeexperience.com.' },
    { status: mail.status === 'fulfilled' ? 503 : 502 },
  )
}
