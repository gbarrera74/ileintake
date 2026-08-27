import { NextRequest, NextResponse } from 'next/server'
import { appendFile } from 'fs/promises'
import { join } from 'path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LOG_PATH = join(process.cwd(), '.lead-log.jsonl')
const MAX_BODY_BYTES = 8192
const HS_TOKEN = process.env.HUBSPOT_PRIVATE_TOKEN
const HS_PORTAL_ID = process.env.HUBSPOT_PORTAL_ID
const HS_FORM_GUID = process.env.HUBSPOT_LEAD_FORM_GUID

type Payload = {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  studentGrade?: string
  programYear?: string
  message?: string
  // honeypot — real users leave this empty
  company?: string
}

const str = (v: unknown, max = 400): string | undefined => {
  if (typeof v !== 'string') return undefined
  const s = v.trim()
  if (!s) return undefined
  return s.slice(0, max)
}

// Optional: forward to HubSpot Forms API when env vars are set.
// Silently no-ops in staging (no keys) so the JSONL log is always the source of truth.
async function forwardToHubspot(lead: Record<string, string>): Promise<void> {
  if (!HS_TOKEN || !HS_PORTAL_ID || !HS_FORM_GUID) return
  const fields = Object.entries(lead).map(([name, value]) => ({ name, value }))
  try {
    await fetch(`https://api.hsforms.com/submissions/v3/integration/submit/${HS_PORTAL_ID}/${HS_FORM_GUID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HS_TOKEN}` },
      body: JSON.stringify({ fields, context: { pageUri: 'ile-lead-form' } }),
      signal: AbortSignal.timeout(7000),
    })
  } catch { /* logger captures success separately; HS is best-effort */ }
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  let body: Payload
  try { body = (await req.json()) as Payload } catch { return NextResponse.json({ error: 'invalid-json' }, { status: 400 }) }

  // Honeypot: silently accept, do not log
  if (str(body.company)) return NextResponse.json({ ok: true }, { status: 200 })

  const email = str(body.email, 200)
  const firstName = str(body.firstName, 100)
  const lastName = str(body.lastName, 100)
  if (!email || !firstName || !lastName) {
    return NextResponse.json({ error: 'missing-required-fields' }, { status: 400 })
  }

  const lead: Record<string, string> = { email, firstname: firstName, lastname: lastName }
  const phone = str(body.phone, 60); if (phone) lead.phone = phone
  const grade = str(body.studentGrade, 40); if (grade) lead.grade = grade
  const year = str(body.programYear, 20); if (year) lead.program_year = year
  const message = str(body.message, 800); if (message) lead.message = message

  const record = {
    ts: new Date().toISOString(),
    source: 'lead-form',
    ip: req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? undefined,
    ua: req.headers.get('user-agent') ?? undefined,
    lead,
  }

  console.error('[lead]', JSON.stringify(record))
  try { await appendFile(LOG_PATH, JSON.stringify(record) + '\n') } catch { /* ignore */ }

  await forwardToHubspot(lead)
  return NextResponse.json({ ok: true }, { status: 200 })
}
