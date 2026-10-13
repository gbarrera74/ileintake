import { NextRequest, NextResponse } from 'next/server'
import { sessionEmail } from '@/lib/portal/session'
import { read } from '@/lib/portal/store'
import { readFormFile } from '@/lib/portal/files'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Blank ILE forms: any signed-in family member or staff can download them.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await sessionEmail('family')) && !(await sessionEmail('staff'))) return new NextResponse('Not found', { status: 404 })
  const { id } = await params
  const f = (await read()).trips.flatMap((t) => t.forms).find((x) => x.id === id)
  const buf = f ? await readFormFile(f).catch(() => null) : null
  if (!f || !buf) return new NextResponse('Not found', { status: 404 })
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': f.mime,
      'Content-Disposition': `attachment; filename="${f.fileName.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
