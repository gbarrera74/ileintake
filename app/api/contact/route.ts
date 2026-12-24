import { NextRequest, NextResponse } from 'next/server'
import { appendFile } from 'fs/promises'
import { join } from 'path'
import { IS_PRODUCTION } from '@/lib/seo/site'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Contact-page messages are emailed to the Team through SendGrid (the same
// account /api/apply uses), with reply-to set to the sender so the Team can
// just hit Reply, and the sender is added to HubSpot as a contact. Each
// message is also appended to a log file as a backup.
//
// Server environment:
//   SENDGRID_API_KEY           SendGrid key (shared with /api/apply)
//   CONTACT_TO                 comma-separated recipients (default: info@irishlifeexperience.com)
//   INQUIRY_FROM               sender, default website@irishlifeexperience.com
//   HUBSPOT_PORTAL_ID          shared with /api/lead (default on the live site: 20930077)
//   HUBSPOT_CONTACT_FORM_GUID  overrides the HubSpot form GUID below

const LOG_PATH = join(process.cwd(), '.contact-log.jsonl')
const MAX_BODY_BYTES = 8192
const RECIPIENTS = (process.env.CONTACT_TO || 'info@irishlifeexperience.com').split(',').map((s) => s.trim()).filter(Boolean)
const FROM = process.env.INQUIRY_FROM ?? 'website@irishlifeexperience.com'
const SG_KEY = process.env.SENDGRID_API_KEY
const HS_TOKEN = process.env.HUBSPOT_PRIVATE_TOKEN
// The portal ID and form GUID are public (they appear in any HubSpot embed code),
// so the live site uses them by default. Dev servers and preview tunnels don't,
// so test submissions never land in the CRM; env vars override either way.
const LIVE = process.env.NODE_ENV === 'production' && IS_PRODUCTION
const HS_PORTAL_ID = process.env.HUBSPOT_PORTAL_ID || (LIVE ? '20930077' : undefined)
// Same form as /api/lead: "Website - Request Information (irishlifeexperience.com)"
// in HubSpot → Marketing → Forms. Submissions show the page name "contact-form".
const HS_FORM_GUID = process.env.HUBSPOT_CONTACT_FORM_GUID || (LIVE ? '65d5f642-a3d1-4ba1-b585-ed56b1004de5' : undefined)

type Payload = {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  message?: string
  company?: string // honeypot
}

type Lead = { email: string; firstName: string; lastName: string; phone: string; message: string }

const str = (v: unknown, max = 400): string | undefined => {
  if (typeof v !== 'string') return undefined
  const s = v.trim()
  return s ? s.slice(0, max) : undefined
}

/** Crude per-instance rate limit — enough to stop casual form spam. */
const hits = new Map<string, { n: number; reset: number }>()
function rateLimited(ip: string) {
  const now = Date.now()
  const rec = hits.get(ip)
  if (!rec || now > rec.reset) { hits.set(ip, { n: 1, reset: now + 10 * 60_000 }); return false }
  rec.n += 1
  return rec.n > 5
}

async function sendEmail(lead: Lead): Promise<boolean> {
  if (!SG_KEY || !RECIPIENTS.length) return false
  const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${SG_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      personalizations: [{ to: RECIPIENTS.map((email) => ({ email })) }],
      from: { email: FROM, name: 'ILE Website' },
      reply_to: { email: lead.email, name: `${lead.firstName} ${lead.lastName}` },
      subject: `Website message from ${lead.firstName} ${lead.lastName}`,
      content: [{
        type: 'text/plain',
        value: [
          `New message from the irishlifeexperience.com contact page`,
          '',
          `Name:  ${lead.firstName} ${lead.lastName}`,
          `Email: ${lead.email}`,
          `Phone: ${lead.phone}`,
          '',
          lead.message,
          '',
          `— Reply to this email to answer ${lead.firstName} directly.`,
        ].join('\n'),
      }],
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`sendgrid ${res.status} ${(await res.text()).slice(0, 300)}`)
  return true
}

async function sendHubspot(lead: Lead, req: NextRequest): Promise<boolean> {
  if (!HS_PORTAL_ID || !HS_FORM_GUID) return false
  const fields = Object.entries({
    email: lead.email, firstname: lead.firstName, lastname: lead.lastName, phone: lead.phone, message: lead.message,
  }).map(([name, value]) => ({ name, value }))
  const hutk = req.cookies.get('hubspotutk')?.value
  const res = await fetch(`https://api.hsforms.com/submissions/v3/integration/${HS_TOKEN ? 'secure/' : ''}submit/${HS_PORTAL_ID}/${HS_FORM_GUID}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(HS_TOKEN && { Authorization: `Bearer ${HS_TOKEN}` }) },
    body: JSON.stringify({
      fields,
      context: { pageUri: req.headers.get('referer') ?? 'https://irishlifeexperience.com/contact/', pageName: 'contact-form', ...(hutk && { hutk }) },
    }),
    signal: AbortSignal.timeout(7000),
  })
  if (!res.ok) throw new Error(`hubspot ${res.status} ${(await res.text()).slice(0, 300)}`)
  return true
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (rateLimited(ip)) return NextResponse.json({ error: 'too-many-requests' }, { status: 429 })

  let body: Payload
  try { body = (await req.json()) as Payload } catch { return NextResponse.json({ error: 'invalid-json' }, { status: 400 }) }

  // Honeypot: accept silently so bots learn nothing, deliver nothing.
  if (str(body.company)) {
    console.error('[contact] honeypot filled, dropped', new Date().toISOString())
    return NextResponse.json({ ok: true }, { status: 200 })
  }

  const email = str(body.email, 200)
  const firstName = str(body.firstName, 100)
  const lastName = str(body.lastName, 100)
  const phone = str(body.phone, 60)
  const message = str(body.message, 2000)
  if (!email || !firstName || !lastName || !phone || !message) {
    return NextResponse.json({ error: 'missing-required-fields' }, { status: 400 })
  }
  const lead = { email, firstName, lastName, phone, message }

  // Backup copy, whatever happens to the email.
  const record = { ts: new Date().toISOString(), source: 'contact-form', ip, ua: req.headers.get('user-agent') ?? undefined, lead }
  try { await appendFile(LOG_PATH, JSON.stringify(record) + '\n') } catch { /* ignore */ }

  const [mail, hs] = await Promise.allSettled([sendEmail(lead), sendHubspot(lead, req)])
  const outcome = (r: PromiseSettledResult<boolean>) =>
    r.status === 'fulfilled' ? (r.value ? 'sent' : 'not-configured') : `failed: ${(r.reason as Error).message}`
  const result = { email: outcome(mail), hubspot: outcome(hs) }
  console.error('[contact]', JSON.stringify({ ts: record.ts, ...result }))

  // If the message reached the Team by either route, it's delivered. Otherwise
  // tell the visitor so they can email us directly.
  if (result.email === 'sent' || result.hubspot === 'sent') return NextResponse.json({ ok: true })
  const notConfigured = result.email === 'not-configured' && result.hubspot === 'not-configured'
  return NextResponse.json({ error: 'delivery-unavailable' }, { status: notConfigured ? 503 : 502 })
}
