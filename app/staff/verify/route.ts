import { NextRequest, NextResponse } from 'next/server'
import { consumeLoginToken, startSession } from '@/lib/portal/session'
import { portalUrl } from '@/lib/portal/url'

export const dynamic = 'force-dynamic'

// Staff sign-in links land here. Only links made on the staff sign-in page work.
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('t') ?? ''
  const email = token ? await consumeLoginToken('staff', token) : null
  if (!email) return NextResponse.redirect(portalUrl('/login/?as=staff&expired=1', req.url))
  await startSession('staff', email)
  return NextResponse.redirect(portalUrl('/staff/', req.url))
}
