import { NextRequest, NextResponse } from 'next/server'
import { portalUrl } from '@/lib/portal/url'
import { sessionEmail } from '@/lib/portal/session'
import { read, update, newId } from '@/lib/portal/store'
import { readSpreadsheet } from '@/lib/portal/xlsx'
import { importWorkbook } from '@/lib/portal/importer'
import { bodyTooLarge } from '@/lib/portal/files'
import { scanOther } from '@/lib/portal/scan'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX = 10 * 1024 * 1024

// Staff upload the applicant spreadsheet; nothing is saved until they confirm on /staff/import/.
export async function POST(req: NextRequest) {
  const email = await sessionEmail('staff')
  if (!email) return NextResponse.redirect(portalUrl('/login/?as=staff', req.url), 303)
  const back = (q = '') => NextResponse.redirect(portalUrl(`/staff/import/${q}`, req.url), 303)
  if (bodyTooLarge(req, MAX)) return back('?err=' + encodeURIComponent('That file is larger than 10 MB.'))
  const fd = await req.formData()
  const file = fd.get('file') as File | null
  if (!file || !file.size) return back('?err=' + encodeURIComponent('Please choose a spreadsheet.'))
  if (file.size > MAX) return back('?err=' + encodeURIComponent('That file is larger than 10 MB.'))

  const bytes = Buffer.from(await file.arrayBuffer())
  const verdict = await scanOther(bytes)
  if (!verdict.ok) {
    await audit(email, 'upload blocked by safety scan', 'applicant spreadsheet', `${file.name}: ${verdict.threat}`)
    return back('?err=' + encodeURIComponent(verdict.message))
  }
  await audit(email, 'uploaded applicant spreadsheet', undefined, file.name)

  let parsed
  try {
    const sheets = readSpreadsheet(bytes)
    const price = Math.round(parseFloat(String(fd.get('price') ?? '6550').replace(/[$,\s]/g, '')) * 100) || 655000
    parsed = importWorkbook(sheets, {
      status: fd.get('status') === 'accepted' ? 'accepted' : 'applicant',
      price,
      existing: (await read()).enrollments,
      by: email,
    })
  } catch (e) {
    console.error('[portal] import failed', (e as Error).message)
    return back('?err=' + encodeURIComponent('We couldn’t read that file. Please upload the .xlsx spreadsheet (or save it as .csv).'))
  }
  if (!parsed.enrollments.length && !parsed.donations.length) {
    return back('?err=' + encodeURIComponent('No students or donations found. The first row needs headings like "First Name" and "Last Name".'))
  }
  await update((d) => {
    d.pendingImport = { id: newId(), fileName: file.name.slice(-120), createdAt: new Date().toISOString(), by: email, ...parsed }
  })
  return back()
}
