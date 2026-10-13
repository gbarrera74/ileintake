import { NextRequest, NextResponse } from 'next/server'
import { sessionEmail, isFamilyOf } from '@/lib/portal/session'
import { read } from '@/lib/portal/store'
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
  const email = staff ?? (family && e && isFamilyOf(family, e) ? family : null)
  if (!e || !u || !email) return new NextResponse('Not found', { status: 404 })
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
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
