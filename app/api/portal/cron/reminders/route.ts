import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { SITE_URL } from '@/lib/seo/site'
import { runReminders } from '@/lib/portal/reminders'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Called once a day by the server's scheduled task (see PORTAL.md):
//   curl -fsS -X POST -H "Authorization: Bearer $PORTAL_CRON_SECRET" http://127.0.0.1:3002/api/portal/cron/reminders/
export async function POST(req: NextRequest) {
  const secret = process.env.PORTAL_CRON_SECRET
  const got = Buffer.from(req.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const result = await runReminders(process.env.NODE_ENV === 'production' ? SITE_URL : req.nextUrl.origin)
  return NextResponse.json(result)
}
