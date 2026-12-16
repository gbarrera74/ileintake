import { NextRequest, NextResponse } from 'next/server'
import { portalUrl } from '@/lib/portal/url'
import { sessionEmail, isFamilyOf } from '@/lib/portal/session'
import { read, update, newId, syncContracts } from '@/lib/portal/store'
import { checkFile, saveUpload, bodyTooLarge, overQuota } from '@/lib/portal/files'
import type { UploadKind } from '@/lib/portal/types'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const KINDS: UploadKind[] = ['form', 'passport', 'photo', 'insurance', 'eta', 'other']

// Families upload completed forms, passport copies, insurance cards and a photo here.
// A plain route (not a server action) so phone photos over 1 MB are accepted.
export async function POST(req: NextRequest) {
  const email = await sessionEmail('family')
  if (!email) return NextResponse.redirect(portalUrl('/login/', req.url), 303)

  if (bodyTooLarge(req)) return NextResponse.json({ error: 'That file is larger than 10 MB. Please upload a smaller photo or PDF.' }, { status: 413 })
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
  if (!e || !isFamilyOf(email, e) || !KINDS.includes(kind)) {
    await audit(email, 'upload refused', e ? `${e.student.firstName} ${e.student.lastName}` : enrollmentId, !e || !isFamilyOf(email, e) ? 'not this family’s student' : 'unknown kind of document')
    return back('Something went wrong. Please try again.')
  }
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  if (kind === 'form' && !trip.forms.some((f) => f.id === formId && f.returnBy !== 'mail')) return back('That form is no longer listed.')

  const checked = await checkFile(fd.get('file') as File | null, { imagesOnly: kind === 'photo', kind, by: email, target: `${e.student.firstName} ${e.student.lastName}` })
  if (typeof checked === 'string') return back(checked)
  const full = overQuota(e.uploads ?? [], checked.size)
  if (full) return back(full)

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
    if (kind === 'photo') tick('photo')
    if (kind === 'eta') tick('eta')
    if (kind === 'form') syncContracts(en, d.trips.find((x) => x.id === en.tripId) ?? d.trips[0])
  })
  await audit(email, 'uploaded document', `${e.student.firstName} ${e.student.lastName}`, `${kind}: ${checked.fileName}`)
  return back('Uploaded — thank you!', true)
}
