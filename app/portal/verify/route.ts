import { NextRequest, NextResponse } from 'next/server'
import { consumeLoginToken, startSession } from '@/lib/portal/session'

export const dynamic = 'force-dynamic'

// Opening the emailed link lands here: swap the one-time token for a session.
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('t') ?? ''
  const email = token ? await consumeLoginToken(token) : null
  const to = req.nextUrl.clone()
  to.search = ''
  if (!email) {
    to.pathname = '/portal/login/'
    to.searchParams.set('expired', '1')
    return NextResponse.redirect(to)
  }
  await startSession(email)
  to.pathname = '/portal/'
  return NextResponse.redirect(to)
}
