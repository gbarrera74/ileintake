import { NextRequest, NextResponse } from 'next/server'
import { portalUrl } from '@/lib/portal/url'
import { sessionEmail } from '@/lib/portal/session'
import { update, newId, FORM_CHECKLIST_KEYS } from '@/lib/portal/store'
import { checkFile, saveForm, bodyTooLarge } from '@/lib/portal/files'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Staff add a blank form (PDF or image) that every family on the trip can download.
export async function POST(req: NextRequest) {
  const email = await sessionEmail('staff')
  if (!email) return NextResponse.redirect(portalUrl('/login/?as=staff', req.url), 303)
  if (bodyTooLarge(req)) return NextResponse.json({ error: 'That file is larger than 10 MB.' }, { status: 413 })
  const fd = await req.formData()
  const back = (q: string) => NextResponse.redirect(portalUrl(`/staff/trip/?${q}#forms`, req.url), 303)
  const title = String(fd.get('title') ?? '').trim()
  if (!title) return back('formErr=' + encodeURIComponent('Please give the form a title.'))
  const checked = await checkFile(fd.get('file') as File | null, { kind: 'form', by: email, target: 'blank form' })
  if (typeof checked === 'string') return back('formErr=' + encodeURIComponent(checked))
  const id = newId()
  await saveForm(id, checked.buf)
  await update((d) => {
    d.trips[0].forms.push({
      id, title,
      description: String(fd.get('description') ?? '').trim() || undefined,
      fileName: checked.fileName, mime: checked.mime,
      required: fd.get('required') === 'on',
      ...((FORM_CHECKLIST_KEYS as readonly string[]).includes(String(fd.get('checklistKey'))) ? { checklistKey: String(fd.get('checklistKey')) } : {}),
      ...(String(fd.get('returnBy')).startsWith('mail') ? { returnBy: 'mail' as const, notarize: fd.get('returnBy') === 'mail-notarized' } : {}),
    })
  })
  await audit(email, 'added blank form', title, checked.fileName)
  return back('formOk=1')
}
