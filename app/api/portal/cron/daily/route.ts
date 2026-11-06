import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'
import { PORTAL_ORIGIN } from '@/lib/seo/site'
import { runReminders } from '@/lib/portal/reminders'
import { runCampaigns } from '@/lib/portal/campaigns'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Called once a day by the server's scheduled task (see PORTAL.md): payment
// reminders and scheduled emails.
//   curl -fsS -X POST -H "Authorization: Bearer $PORTAL_CRON_SECRET" http://127.0.0.1:3002/api/portal/cron/daily/
export async function POST(req: NextRequest) {
  const secret = process.env.PORTAL_CRON_SECRET
  const got = Buffer.from(req.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const origin = process.env.NODE_ENV === 'production' ? PORTAL_ORIGIN : req.nextUrl.origin
  const reminders = await runReminders(origin)
  const emails = await runCampaigns(origin)
  await audit('daily task', 'ran the daily task', undefined, `reminders sent ${reminders.sent}, failed ${reminders.failed}; emails sent ${emails.sent}, failed ${emails.failed}`)
  return NextResponse.json({ reminders, emails })
}
