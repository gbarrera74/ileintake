import { NextRequest, NextResponse } from 'next/server'
import { PORTAL_ORIGIN, SITE_URL } from '@/lib/seo/site'

// The dashboard lives at portal.irishlifeexperience.com and the marketing site at
// irishlifeexperience.com, both served by this one app. Anything asked for on the
// wrong address is sent to the right one, so the site's Login button and the
// shared header's links work from either side. Nothing happens on test sites and
// locally, where both are the same address. /api, /_next and files are left alone.

const portalHost = new URL(PORTAL_ORIGIN).host
const isDashboard = (path: string) => /^\/(login|portal|staff)(\/|$)/.test(path)

export function proxy(req: NextRequest) {
  if (PORTAL_ORIGIN === SITE_URL) return NextResponse.next()
  // Behind Apache the Host header can be the internal address; the forwarded one is the public address.
  const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0].trim()
  const { pathname, search } = req.nextUrl
  const dashboard = isDashboard(pathname)

  if (host === portalHost) {
    if (pathname === '/') return NextResponse.redirect(`${PORTAL_ORIGIN}/login/${search}`, 307)
    return dashboard ? NextResponse.next() : NextResponse.redirect(`${SITE_URL}${pathname}${search}`, 307)
  }
  return dashboard ? NextResponse.redirect(`${PORTAL_ORIGIN}${pathname}${search}`, 307) : NextResponse.next()
}

export const config = { matcher: ['/((?!api/|_next/|.*\\.[^/]+$).*)'] }
