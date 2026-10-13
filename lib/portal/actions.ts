'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { SITE_URL } from '@/lib/seo/site'
import { update, read, newId, defaultSchedule, DEFAULT_CHECKLIST, balance, emailsFor, scheduleStatus } from './store'
import { normEmail, knownEmail, createLoginToken, endSession, requireAdmin, requireEmail, isAdmin, canAccess } from './session'
import { removeUpload, removeForm, removeAllUploads } from './files'
import { sendLoginEmail } from './email'
import { createCheckout, stripeEnabled } from './stripe'
import type { PaymentMethod } from './types'

/** Public origin for links in emails and Stripe redirects. */
async function origin() {
  if (process.env.NODE_ENV === 'production') return SITE_URL
  const h = await headers()
  return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const cents = (v: string) => Math.round(parseFloat(v.replace(/[$,\s]/g, '')) * 100) || 0
const isoDate = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')

// ── Sign-in ──

const recent = new Map<string, number[]>()
function throttled(key: string) {
  const now = Date.now()
  const hits = (recent.get(key) ?? []).filter((t) => now - t < 15 * 60_000)
  hits.push(now)
  recent.set(key, hits)
  return hits.length > 5
}

export type LoginState = { status: 'idle' | 'sent' | 'error'; message?: string }

export async function requestLink(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const email = normEmail(str(fd, 'email'))
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: 'error', message: 'Please enter a valid email address.' }

  const ip = (await headers()).get('cf-connecting-ip') ?? 'local'
  if (throttled(`e:${email}`) || throttled(`i:${ip}`)) {
    return { status: 'error', message: 'Too many requests. Please wait a few minutes and try again.' }
  }

  // Same answer whether or not the email is on file, so the form can't be used to look families up.
  const sent: LoginState = { status: 'sent', message: `If ${email} is on an ILE enrollment, a sign-in link is on its way. Check your inbox (and spam folder).` }
  if (!(await knownEmail(email))) return sent

  try {
    const token = await createLoginToken(email)
    await sendLoginEmail(email, `${await origin()}/portal/verify/?t=${token}`)
  } catch (e) {
    console.error('[portal] sign-in email failed', (e as Error).message)
    return { status: 'error', message: 'We couldn’t send the email just now. Please try again, or call 855-IRISH-LIFE.' }
  }
  return sent
}

export async function signOut() {
  await endSession()
  redirect('/portal/login/')
}

// ── Online payment ──

export async function payOnline(fd: FormData) {
  const email = await requireEmail()
  if (!stripeEnabled()) redirect('/portal/')
  const data = await read()
  const e = data.enrollments.find((x) => x.id === str(fd, 'enrollmentId'))
  if (!e || !(emailsFor(e).includes(email) || isAdmin(email))) redirect('/portal/')

  const due = balance(e)
  const nextDue = scheduleStatus(e).find((s) => s.remaining > 0)?.remaining ?? due
  const choice = str(fd, 'amount')
  const amount = choice === 'balance' ? due : choice === 'next' ? nextDue : Math.min(due, cents(choice))
  if (amount < 100) redirect(`/portal/?s=${e.id}`)

  const url = await createCheckout({
    enrollmentId: e.id,
    studentName: `${e.student.firstName} ${e.student.lastName}`,
    amountCents: amount,
    email,
    origin: await origin(),
  })
  redirect(url)
}

// ── Staff admin ──

function parseGuardians(fd: FormData) {
  return [1, 2]
    .map((n) => ({ name: str(fd, `g${n}Name`), email: normEmail(str(fd, `g${n}Email`)) }))
    .filter((g) => g.email)
}

export async function createEnrollment(fd: FormData) {
  await requireAdmin()
  const data = await read()
  const tripId = data.trips[0].id
  const price = cents(str(fd, 'price') || '6550')
  const id = await update((d) => {
    const id = newId()
    d.enrollments.push({
      id,
      tripId,
      student: { firstName: str(fd, 'firstName'), lastName: str(fd, 'lastName'), email: normEmail(str(fd, 'studentEmail')) || undefined },
      guardians: parseGuardians(fd),
      price,
      schedule: defaultSchedule(price),
      payments: [],
      checklist: DEFAULT_CHECKLIST.map((c) => ({ ...c, done: c.key === 'application' })),
      createdAt: new Date().toISOString(),
    })
    return id
  })
  redirect(`/portal/admin/${id}/`)
}

export async function saveEnrollment(fd: FormData) {
  await requireAdmin()
  const id = str(fd, 'id')
  await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return
    e.student = { firstName: str(fd, 'firstName'), lastName: str(fd, 'lastName'), email: normEmail(str(fd, 'studentEmail')) || undefined }
    e.guardians = parseGuardians(fd)
    e.price = cents(str(fd, 'price'))
    e.connectingFrom = str(fd, 'connectingFrom') || undefined
    e.roommateNotes = str(fd, 'roommateNotes') || undefined
    e.schedule = e.schedule.map((s, i) => ({
      label: str(fd, `s${i}Label`) || s.label,
      amount: cents(str(fd, `s${i}Amount`)),
      due: isoDate(str(fd, `s${i}Due`)) || s.due,
    }))
    e.checklist = e.checklist.map((c) => {
      const done = fd.get(`c_${c.key}`) === 'on'
      return { ...c, done, doneAt: done ? c.doneAt ?? new Date().toISOString().slice(0, 10) : undefined }
    })
  })
  revalidatePath('/portal', 'layout')
  redirect(`/portal/admin/${id}/?saved=1`)
}

export async function addPayment(fd: FormData) {
  await requireAdmin()
  const id = str(fd, 'id')
  const amount = cents(str(fd, 'amount'))
  if (amount > 0) {
    await update((d) => {
      d.enrollments.find((x) => x.id === id)?.payments.push({
        id: newId(),
        date: isoDate(str(fd, 'date')) || new Date().toISOString().slice(0, 10),
        amount,
        method: (str(fd, 'method') || 'check') as PaymentMethod,
        note: str(fd, 'note') || undefined,
      })
    })
  }
  revalidatePath('/portal', 'layout')
  redirect(`/portal/admin/${id}/`)
}

export async function deletePayment(fd: FormData) {
  await requireAdmin()
  const id = str(fd, 'id')
  const pid = str(fd, 'paymentId')
  await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (e) e.payments = e.payments.filter((p) => p.id !== pid)
  })
  revalidatePath('/portal', 'layout')
  redirect(`/portal/admin/${id}/`)
}

export async function deleteEnrollment(fd: FormData) {
  await requireAdmin()
  const id = str(fd, 'id')
  if (str(fd, 'confirm') !== 'DELETE') redirect(`/portal/admin/${id}/`)
  await update((d) => { d.enrollments = d.enrollments.filter((x) => x.id !== id) })
  await removeAllUploads(id)
  redirect('/portal/admin/')
}

/** Itinerary lines: "YYYY-MM-DD | Base | Title | Details". Contacts: "Name | Role | Phone | Email". Dates: "YYYY-MM-DD | Label". */
export async function saveTrip(fd: FormData) {
  await requireAdmin()
  const lines = (k: string) => str(fd, k).split('\n').map((l) => l.trim()).filter(Boolean)
  const cells = (l: string) => l.split('|').map((c) => c.trim())
  await update((d) => {
    const t = d.trips[0]
    t.name = str(fd, 'name') || t.name
    t.departs = isoDate(str(fd, 'departs')) || t.departs
    t.returns = isoDate(str(fd, 'returns')) || t.returns
    t.outboundFlight = str(fd, 'outboundFlight')
    t.returnFlight = str(fd, 'returnFlight')
    t.announcements = str(fd, 'announcements')
    t.itinerary = lines('itinerary').map(cells).map(([date, base, title, ...rest]) => ({
      date: isoDate(date ?? '') || t.departs, base: base ?? '', title: title ?? '', details: rest.join(' | ') || undefined,
    }))
    t.packing = lines('packing')
    t.contacts = lines('contacts').map(cells).map(([name, role, phone, email]) => ({ name: name ?? '', role: role ?? '', phone: phone || undefined, email: email || undefined }))
    t.importantDates = lines('importantDates').map(cells).map(([date, ...label]) => ({ date: isoDate(date ?? '') || t.departs, label: label.join(' | ') }))
  })
  revalidatePath('/portal', 'layout')
  redirect('/portal/admin/trip/?saved=1')
}

// ── Documents & medical ──

export async function saveMedical(fd: FormData) {
  const email = await requireEmail()
  const id = str(fd, 'id')
  const ok = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e || !canAccess(email, e)) return false
    e.medical = {
      allergies: str(fd, 'allergies'),
      medications: str(fd, 'medications'),
      conditions: str(fd, 'conditions'),
      dietary: str(fd, 'dietary'),
      otherNotes: str(fd, 'otherNotes'),
      doctorName: str(fd, 'doctorName'),
      doctorPhone: str(fd, 'doctorPhone'),
      insuranceProvider: str(fd, 'insuranceProvider'),
      insurancePolicy: str(fd, 'insurancePolicy'),
      emergency: [1, 2].map((n) => ({ name: str(fd, `e${n}Name`), relation: str(fd, `e${n}Relation`), phone: str(fd, `e${n}Phone`) })).filter((x) => x.name || x.phone),
      passportName: str(fd, 'passportName'),
      passportExpiry: isoDate(str(fd, 'passportExpiry')),
      consentTreatment: fd.get('consentTreatment') === 'on',
      updatedAt: new Date().toISOString(),
      updatedBy: email,
    }
    const c = e.checklist.find((x) => x.key === 'medical')
    if (c && !c.done && e.medical.consentTreatment && e.medical.emergency.length) { c.done = true; c.doneAt = new Date().toISOString().slice(0, 10) }
    return true
  })
  revalidatePath('/portal', 'layout')
  redirect(ok ? `/portal/medical/?s=${id}&saved=1` : '/portal/')
}

export async function deleteUpload(fd: FormData) {
  const email = await requireEmail()
  const id = str(fd, 'id')
  const uploadId = str(fd, 'uploadId')
  const removed = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e || !canAccess(email, e)) return false
    const before = e.uploads?.length ?? 0
    e.uploads = (e.uploads ?? []).filter((u) => u.id !== uploadId)
    return e.uploads.length < before
  })
  if (removed) await removeUpload(id, uploadId)
  revalidatePath('/portal', 'layout')
  redirect(str(fd, 'back') === 'admin' ? `/portal/admin/${id}/` : `/portal/documents/?s=${id}`)
}

export async function deleteForm(fd: FormData) {
  await requireAdmin()
  const formId = str(fd, 'formId')
  await update((d) => { for (const t of d.trips) t.forms = t.forms.filter((f) => f.id !== formId) })
  await removeForm(formId)
  revalidatePath('/portal', 'layout')
  redirect('/portal/admin/trip/#forms')
}
