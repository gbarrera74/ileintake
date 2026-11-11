import { NextRequest, NextResponse } from 'next/server'
import { appendFile, readFile } from 'fs/promises'
import { join } from 'path'
import { IS_PRODUCTION } from '@/lib/seo/site'
import { PARENT_GUIDE } from '@/lib/forms/guide'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LOG_PATH = join(process.cwd(), '.lead-log.jsonl')
const MAX_BODY_BYTES = 8192
const HS_TOKEN = process.env.HUBSPOT_PRIVATE_TOKEN
// The portal ID and form GUID are public (they appear in any HubSpot embed code),
// so the live site uses them by default. Dev servers and preview tunnels don't,
// so test submissions never land in the CRM; env vars override either way.
const LIVE = process.env.NODE_ENV === 'production' && IS_PRODUCTION
const HS_PORTAL_ID = process.env.HUBSPOT_PORTAL_ID || (LIVE ? '20930077' : undefined)
// "Website - Request Information (irishlifeexperience.com)" in HubSpot → Marketing → Forms
const HS_FORM_GUID = process.env.HUBSPOT_LEAD_FORM_GUID || (LIVE ? '65d5f642-a3d1-4ba1-b585-ed56b1004de5' : undefined)
// The Parent Guide email goes out through SendGrid, the account /api/apply and /api/contact use.
const SG_KEY = process.env.SENDGRID_API_KEY
const FROM = process.env.INQUIRY_FROM ?? 'website@irishlifeexperience.com'

type Payload = {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  studentGrade?: string
  programYear?: string
  message?: string
  /** Which form sent it, e.g. 'hero-request-info'. Logged only. */
  source?: string
  /** Email the Parent Guide PDF to this address (the blog's guide popup). */
  emailGuide?: boolean
  // honeypot — real users leave this empty
  company?: string
}

const str = (v: unknown, max = 400): string | undefined => {
  if (typeof v !== 'string') return undefined
  const s = v.trim()
  if (!s) return undefined
  return s.slice(0, max)
}

// Forward to the HubSpot Forms API when env vars are set (the token is optional:
// with it the secure endpoint is used). No-ops in staging (no keys) so the
// JSONL log is always the source of truth.
async function forwardToHubspot(lead: Record<string, string>, req: NextRequest, source: string): Promise<string> {
  if (!HS_PORTAL_ID || !HS_FORM_GUID) return 'not-configured'
  const fields = Object.entries(lead).map(([name, value]) => ({ name, value }))
  const hutk = req.cookies.get('hubspotutk')?.value
  try {
    const res = await fetch(`https://api.hsforms.com/submissions/v3/integration/${HS_TOKEN ? 'secure/' : ''}submit/${HS_PORTAL_ID}/${HS_FORM_GUID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(HS_TOKEN && { Authorization: `Bearer ${HS_TOKEN}` }) },
      body: JSON.stringify({
        fields,
        context: { pageUri: req.headers.get('referer') ?? 'https://irishlifeexperience.com/', pageName: source, ...(hutk && { hutk }) },
      }),
      signal: AbortSignal.timeout(7000),
    })
    return res.ok ? 'sent' : `failed: ${res.status} ${(await res.text()).slice(0, 300)}`
  } catch (e) {
    return `failed: ${(e as Error).message}`
  }
}

// Sends the Parent Guide to the parent, attached and as a link.
async function emailGuide(to: string, firstName: string): Promise<string> {
  if (!SG_KEY) return 'not-configured'
  try {
    const pdf = await readFile(join(process.cwd(), 'public', PARENT_GUIDE.path))
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${SG_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: { email: FROM, name: 'Irish Life Experience' },
        reply_to: { email: 'info@irishlifeexperience.com', name: 'Irish Life Experience' },
        subject: `Your ${PARENT_GUIDE.title}`,
        content: [{
          type: 'text/plain',
          value: [
            `Hi ${firstName},`,
            '',
            `Thanks for your interest in the Irish Life Experience. Your ${PARENT_GUIDE.title} is attached: dates, pricing, a sample day, our safety protocols and how to apply.`,
            '',
            `You can also download it here: https://irishlifeexperience.com${PARENT_GUIDE.path}`,
            '',
            'Questions? Just reply to this email and a real person will answer.',
            '',
            'Go raibh maith agat,',
            'The Irish Life Experience team',
          ].join('\n'),
        }],
        attachments: [{ content: pdf.toString('base64'), filename: PARENT_GUIDE.filename, type: 'application/pdf', disposition: 'attachment' }],
      }),
      signal: AbortSignal.timeout(10_000),
    })
    return res.ok ? 'sent' : `failed: ${res.status} ${(await res.text()).slice(0, 300)}`
  } catch (e) {
    return `failed: ${(e as Error).message}`
  }
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  let body: Payload
  try { body = (await req.json()) as Payload } catch { return NextResponse.json({ error: 'invalid-json' }, { status: 400 }) }

  // Honeypot: silently accept, do not log
  if (str(body.company)) {
    console.error('[lead] honeypot filled, dropped', new Date().toISOString())
    return NextResponse.json({ ok: true }, { status: 200 })
  }

  const email = str(body.email, 200)
  const firstName = str(body.firstName, 100)
  const lastName = str(body.lastName, 100)
  const phone = str(body.phone, 60)
  if (!email || !firstName || !lastName || !phone) {
    return NextResponse.json({ error: 'missing-required-fields' }, { status: 400 })
  }

  const lead: Record<string, string> = { email, firstname: firstName, lastname: lastName, phone }
  const grade = str(body.studentGrade, 40); if (grade) lead.grade = grade
  const year = str(body.programYear, 20); if (year) lead.program_year = year
  const message = str(body.message, 800); if (message) lead.message = message
  const source = str(body.source, 40) ?? 'lead-form'
  // Tell the team in HubSpot that this lead came for the guide.
  if (source === PARENT_GUIDE.source) lead.message = [`Requested the ${PARENT_GUIDE.title}.`, message].filter(Boolean).join('\n\n')

  const record = {
    ts: new Date().toISOString(),
    source,
    ip: req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? undefined,
    ua: req.headers.get('user-agent') ?? undefined,
    lead,
  }

  try { await appendFile(LOG_PATH, JSON.stringify(record) + '\n') } catch { /* ignore */ }

  // HubSpot is best-effort: the lead is already in the log, so the visitor still gets a success.
  const [hubspot, guide] = await Promise.all([
    forwardToHubspot(lead, req, record.source),
    body.emailGuide === true ? emailGuide(email, firstName) : Promise.resolve(undefined),
  ])
  console.error('[lead]', JSON.stringify({ ...record, hubspot, ...(guide && { guide }) }))
  // `emailed` lets the popup say whether the guide is on its way; the download works either way.
  return NextResponse.json({ ok: true, ...(guide && { emailed: guide === 'sent' }) }, { status: 200 })
}
