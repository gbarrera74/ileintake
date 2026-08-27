import { NextRequest, NextResponse } from 'next/server'
import { appendFile } from 'fs/promises'
import { join } from 'path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LOG_PATH = join(process.cwd(), '.contact-log.jsonl')
const MAX_BODY_BYTES = 8192

type Payload = {
  firstName?: string
  lastName?: string
  email?: string
  message?: string
  company?: string // honeypot
}

const str = (v: unknown, max = 400): string | undefined => {
  if (typeof v !== 'string') return undefined
  const s = v.trim()
  return s ? s.slice(0, max) : undefined
}

export async function POST(req: NextRequest) {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  let body: Payload
  try { body = (await req.json()) as Payload } catch { return NextResponse.json({ error: 'invalid-json' }, { status: 400 }) }

  if (str(body.company)) return NextResponse.json({ ok: true }, { status: 200 })

  const email = str(body.email, 200)
  const firstName = str(body.firstName, 100)
  const lastName = str(body.lastName, 100)
  const message = str(body.message, 2000)
  if (!email || !firstName || !lastName || !message) {
    return NextResponse.json({ error: 'missing-required-fields' }, { status: 400 })
  }

  const record = {
    ts: new Date().toISOString(),
    source: 'contact-form',
    ip: req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? undefined,
    ua: req.headers.get('user-agent') ?? undefined,
    lead: { email, firstName, lastName, message },
  }

  console.error('[contact]', JSON.stringify(record))
  try { await appendFile(LOG_PATH, JSON.stringify(record) + '\n') } catch { /* ignore */ }

  return NextResponse.json({ ok: true }, { status: 200 })
}
