import { NextRequest, NextResponse } from 'next/server'
import { consumeLoginToken, startSession } from '@/lib/portal/session'
import { portalUrl } from '@/lib/portal/url'

export const dynamic = 'force-dynamic'

// Opening the emailed link lands here: swap the one-time token for a session.
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('t') ?? ''
  const email = token ? await consumeLoginToken('family', token) : null
  if (!email) return NextResponse.redirect(portalUrl('/portal/login/?expired=1', req.url))
  await startSession('family', email)
  return NextResponse.redirect(portalUrl('/portal/', req.url))
}
