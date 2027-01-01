import { NextRequest, NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { sessionEmail } from '@/lib/portal/session'
import { read } from '@/lib/portal/store'
import { currentStampToken, seasonForTrip } from '@/lib/portal/passport'
import { portalUrl } from '@/lib/portal/url'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// The current QR code for a destination, as a PNG the staff display polls for. The code encodes the
// claim URL a student's camera opens. It is a rotating HMAC token (see passport.ts), not stored
// anywhere, so it can't leak; a stale screenshot stops working within a minute. Staff only.

export async function GET(req: NextRequest, { params }: { params: Promise<{ destId: string }> }) {
  const staff = await sessionEmail('staff')
  if (!staff) return new NextResponse('Unauthorized', { status: 401 })
  const { destId } = await params
  const data = await read()
  const dest = data.destinations?.find((d) => d.id === destId)
  if (!dest || dest.retired) return new NextResponse('Not found', { status: 404 })
  const season = data.seasons?.find((s) => s.destinationIds.includes(destId)) ?? seasonForTrip(data.seasons, data.trips[0]?.id)
  if (!season) return new NextResponse('No season', { status: 404 })

  const { token, validUntil } = currentStampToken(season.id, destId)
  const claim = portalUrl(`/portal/passport/claim/?d=${encodeURIComponent(destId)}&t=${encodeURIComponent(token)}`, req.url).toString()
  const png = await QRCode.toDataURL(claim, { margin: 1, width: 520, errorCorrectionLevel: 'M' })

  return NextResponse.json(
    { png, name: dest.name, validUntil },
    { headers: { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' } },
  )
}
