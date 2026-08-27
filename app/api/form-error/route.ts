import { NextRequest, NextResponse } from 'next/server'
import { appendFile } from 'fs/promises'
import { join } from 'path'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const LOG_PATH = join(process.cwd(), '.form-errors.jsonl')
const MAX_BODY_BYTES = 8192

interface Payload { form: string; error: string; page?: string; extra?: unknown; lead?: unknown }
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max

export async function POST(req: NextRequest) {
  const cl = req.headers.get('content-length')
  if (cl && Number(cl) > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 })

  let body: Payload
  try { body = (await req.json()) as Payload } catch { return new NextResponse(null, { status: 400 }) }
  if (!isStr(body.form, 80) || !isStr(body.error, 1000)) return new NextResponse(null, { status: 400 })

  const record = {
    ts: new Date().toISOString(),
    form: body.form,
    error: body.error,
    page: isStr(body.page ?? '', 500) ? body.page : undefined,
    ip: req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? undefined,
    ua: req.headers.get('user-agent') ?? undefined,
    extra: body.extra,
    lead: body.lead,
  }

  console.error('[form-error]', JSON.stringify(record))
  try { await appendFile(LOG_PATH, JSON.stringify(record) + '\n') } catch { /* ignore */ }
  return new NextResponse(null, { status: 204 })
}
