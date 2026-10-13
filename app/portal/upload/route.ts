import { NextRequest, NextResponse } from 'next/server'
import { portalUrl } from '@/lib/portal/url'
import { sessionEmail, isFamilyOf } from '@/lib/portal/session'
import { read, update, newId } from '@/lib/portal/store'
import { checkFile, saveUpload } from '@/lib/portal/files'
import type { UploadKind } from '@/lib/portal/types'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const KINDS: UploadKind[] = ['form', 'passport', 'photo', 'insurance', 'other']

// Families upload completed forms, passport copies, insurance cards and a photo here.
// A plain route (not a server action) so phone photos over 1 MB are accepted.
export async function POST(req: NextRequest) {
  const email = await sessionEmail('family')
  if (!email) return NextResponse.redirect(portalUrl('/portal/login/', req.url), 303)

  const fd = await req.formData()
  const enrollmentId = String(fd.get('enrollmentId') ?? '')
  const kind = String(fd.get('kind') ?? '') as UploadKind
  const formId = String(fd.get('formId') ?? '') || undefined
  const back = (msg: string, ok = false) => {
    const u = portalUrl('/portal/documents/', req.url)
    u.searchParams.set('s', enrollmentId)
    u.searchParams.set(ok ? 'ok' : 'err', msg)
    return NextResponse.redirect(u, 303)
  }

  const data = await read()
  const e = data.enrollments.find((x) => x.id === enrollmentId)
  if (!e || !isFamilyOf(email, e) || !KINDS.includes(kind)) return back('Something went wrong. Please try again.')
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  if (kind === 'form' && !trip.forms.some((f) => f.id === formId)) return back('That form is no longer listed.')

  const checked = await checkFile(fd.get('file') as File | null, kind === 'photo')
  if (typeof checked === 'string') return back(checked)

  const id = newId()
  await saveUpload(e.id, id, checked.buf)
  await update((d) => {
    const en = d.enrollments.find((x) => x.id === e.id)
    if (!en) return
    en.uploads ??= []
    // A new photo replaces the old one; everything else keeps its history.
    en.uploads.push({ id, kind, formId, fileName: checked.fileName, mime: checked.mime, size: checked.size, uploadedAt: new Date().toISOString(), uploadedBy: email })
    const tick = (key: string) => {
      const c = en.checklist.find((x) => x.key === key)
      if (c && !c.done) { c.done = true; c.doneAt = new Date().toISOString().slice(0, 10) }
    }
    if (kind === 'passport') tick('passport')
    if (kind === 'insurance') tick('insurance')
    if (kind === 'form') {
      const t = d.trips.find((x) => x.id === en.tripId) ?? d.trips[0]
      const required = t.forms.filter((f) => f.required)
      if (required.length && required.every((f) => en.uploads!.some((u) => u.kind === 'form' && u.formId === f.id))) tick('contracts')
    }
  })
  await audit(email, 'uploaded document', `${e.student.firstName} ${e.student.lastName}`, `${kind}: ${checked.fileName}`)
  return back('Uploaded — thank you!', true)
}
