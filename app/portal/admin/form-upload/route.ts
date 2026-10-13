import { NextRequest, NextResponse } from 'next/server'
import { portalUrl } from '@/lib/portal/url'
import { sessionEmail, isAdmin } from '@/lib/portal/session'
import { update, newId } from '@/lib/portal/store'
import { checkFile, saveForm } from '@/lib/portal/files'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Staff add a blank form (PDF or image) that every family on the trip can download.
export async function POST(req: NextRequest) {
  const email = await sessionEmail()
  if (!email || !isAdmin(email)) return NextResponse.redirect(portalUrl('/portal/', req.url), 303)
  const fd = await req.formData()
  const back = (q: string) => NextResponse.redirect(portalUrl(`/portal/admin/trip/?${q}#forms`, req.url), 303)
  const title = String(fd.get('title') ?? '').trim()
  if (!title) return back('formErr=' + encodeURIComponent('Please give the form a title.'))
  const checked = await checkFile(fd.get('file') as File | null)
  if (typeof checked === 'string') return back('formErr=' + encodeURIComponent(checked))
  const id = newId()
  await saveForm(id, checked.buf)
  await update((d) => {
    d.trips[0].forms.push({
      id, title,
      description: String(fd.get('description') ?? '').trim() || undefined,
      fileName: checked.fileName, mime: checked.mime,
      required: fd.get('required') === 'on',
    })
  })
  return back('formOk=1')
}
