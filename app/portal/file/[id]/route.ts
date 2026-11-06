import { NextRequest, NextResponse } from 'next/server'
import { sessionEmail, isFamilyOf, stepUpOk, stepUpHref } from '@/lib/portal/session'
import { read, isSensitiveUpload } from '@/lib/portal/store'
import { portalUrl } from '@/lib/portal/url'
import { readUpload } from '@/lib/portal/files'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Serves a family upload only to that student's family and to staff.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Either the student's family (family session) or staff (staff session).
  const family = await sessionEmail('family')
  const staff = await sessionEmail('staff')
  if (!family && !staff) return new NextResponse('Not found', { status: 404 })
  const { id } = await params
  const data = await read()
  const e = data.enrollments.find((x) => x.uploads?.some((u) => u.id === id))
  const u = e?.uploads?.find((x) => x.id === id)
  // The student's own family opens their documents freely; staff need a recent authenticator check for medical and identity records.
  const familyOwner = family && e && isFamilyOf(family, e) ? family : null
  const email = familyOwner ?? staff
  if (!e || !u || !email) {
    if (e && u) await audit(family ?? staff ?? 'unknown', 'document access refused', `${e.student.firstName} ${e.student.lastName}`, `${u.kind}: not this family's student`)
    return new NextResponse('Not found', { status: 404 })
  }
  if (!familyOwner) {
    const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
    if (isSensitiveUpload(u, trip) && !(await stepUpOk())) {
      await audit(email, 'document held back: authenticator check needed', `${e.student.firstName} ${e.student.lastName}`, u.kind)
      return NextResponse.redirect(portalUrl(stepUpHref(`${req.nextUrl.pathname}${req.nextUrl.search}`), req.url), 303)
    }
  }
  const buf = await readUpload(e.id, u.id).catch(() => null)
  if (!buf) return new NextResponse('Not found', { status: 404 })
  await audit(email, 'viewed document', `${e.student.firstName} ${e.student.lastName}`, `${u.kind}: ${u.fileName}`)
  const download = req.nextUrl.searchParams.has('download')
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': u.mime,
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${u.fileName.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      // An uploaded file can never run scripts or load anything from this site. Images are also sandboxed;
      // Chrome's built-in PDF viewer won't open a sandboxed document, so PDFs get the same rules without it.
      'Content-Security-Policy': u.mime === 'application/pdf' ? "default-src 'none'; style-src 'unsafe-inline'" : "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
