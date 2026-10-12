import { NextRequest, NextResponse } from 'next/server'
import { appendFile } from 'fs/promises'
import { join } from 'path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Contact-page messages are emailed to the team through SendGrid (the same
// account /api/apply uses), with reply-to set to the sender so the team can
// just hit Reply. Each message is also appended to a log file as a backup.
//
// Server environment:
//   SENDGRID_API_KEY  SendGrid key (shared with /api/apply)
//   CONTACT_TO        comma-separated recipients (default: info@irishlifeexperience.com)
//   INQUIRY_FROM      sender, default website@irishlifeexperience.com

const LOG_PATH = join(process.cwd(), '.contact-log.jsonl')
const MAX_BODY_BYTES = 8192
const RECIPIENTS = (process.env.CONTACT_TO || 'info@irishlifeexperience.com').split(',').map((s) => s.trim()).filter(Boolean)
const FROM = process.env.INQUIRY_FROM ?? 'website@irishlifeexperience.com'
const SG_KEY = process.env.SENDGRID_API_KEY

type Payload = {
  firstName?: string
  lastName?: string
  email?: string
  message?: string
  company?: string // honeypot
}

type Lead = { email: string; firstName: string; lastName: string; message: string }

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

export async function POST(req: NextRequest) {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (rateLimited(ip)) return NextResponse.json({ error: 'too-many-requests' }, { status: 429 })

  let body: Payload
  try { body = (await req.json()) as Payload } catch { return NextResponse.json({ error: 'invalid-json' }, { status: 400 }) }

  // Honeypot: accept silently so bots learn nothing, deliver nothing.
  if (str(body.company)) return NextResponse.json({ ok: true }, { status: 200 })

  const email = str(body.email, 200)
  const firstName = str(body.firstName, 100)
  const lastName = str(body.lastName, 100)
  const message = str(body.message, 2000)
  if (!email || !firstName || !lastName || !message) {
    return NextResponse.json({ error: 'missing-required-fields' }, { status: 400 })
  }
  const lead = { email, firstName, lastName, message }

  // Backup copy, whatever happens to the email.
  const record = { ts: new Date().toISOString(), source: 'contact-form', ip, ua: req.headers.get('user-agent') ?? undefined, lead }
  try { await appendFile(LOG_PATH, JSON.stringify(record) + '\n') } catch { /* ignore */ }

  let outcome: string
  try {
    outcome = (await sendEmail(lead)) ? 'sent' : 'not-configured'
  } catch (e) {
    outcome = `failed: ${(e as Error).message}`
  }
  console.error('[contact]', JSON.stringify({ ts: record.ts, email: outcome }))

  // If the team can't get the message, tell the visitor so they can email us directly.
  if (outcome === 'sent') return NextResponse.json({ ok: true })
  return NextResponse.json({ error: 'email-unavailable' }, { status: outcome === 'not-configured' ? 503 : 502 })
}
