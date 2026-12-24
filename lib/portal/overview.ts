import 'server-only'
import type { Enrollment, Trip } from './types'
import { paidTotal, balance, scheduleStatus, isoToday, daysUntil, formDone, statusOf, ageAt } from './store'
import { REQUIRED_ONLINE, conditionsText, medicalComplete, onlineDone, passportOf } from './online'

// One row per student for the management dashboard and exports: money,
// documents and medical status worked out in one place.

export type StudentRow = ReturnType<typeof studentRow>

export function studentRow(e: Enrollment, trip: Trip, today = isoToday()) {
  const sched = scheduleStatus(e, today)
  const next = sched.find((s) => s.remaining > 0)
  const overdue = sched.filter((s) => s.state === 'overdue')
  const uploads = e.uploads ?? []
  const has = (kind: string, formId?: string) => uploads.some((u) => u.kind === kind && (!formId || u.formId === formId))
  const docs = [
    ...REQUIRED_ONLINE.map((f) => ({ label: f.title, done: onlineDone(e, f.id) })),
    ...trip.forms.filter((f) => f.required).map((f) => ({ label: f.title, done: formDone(e, f) })),
    { label: 'Passport Photo Page', done: has('passport') },
    { label: 'Current Headshot', done: has('photo') },
    { label: 'Insurance', done: has('insurance') },
    { label: 'UK ETA', done: has('eta') },
  ]
  const m = e.medical
  const flag = (v?: string) => Boolean(v && !/^\s*(none|n\/a|no)\.?\s*$/i.test(v))
  const passport = passportOf(e)
  const passportShort = Boolean(passport.expiry && daysUntil(passport.expiry, trip.returns) < 183)
  return {
    e,
    status: statusOf(e),
    active: statusOf(e) === 'accepted',
    age: ageAt(e.profile?.birthdate, trip.departs),
    name: `${e.student.firstName} ${e.student.lastName}`,
    sortName: `${e.student.lastName} ${e.student.firstName}`.toLowerCase(),
    guardians: e.guardians,
    price: e.price,
    paid: paidTotal(e),
    balance: balance(e),
    next,
    overdueAmount: overdue.reduce((s, x) => s + x.remaining, 0),
    isOverdue: overdue.length > 0,
    docs,
    docsDone: docs.filter((d) => d.done).length,
    docsMissing: docs.filter((d) => !d.done).map((d) => d.label).sort((a, b) => a.localeCompare(b)),
    medicalDone: medicalComplete(e),
    medicalAlerts: [flag(m?.allergies) && 'Allergies', flag(m?.medications) && 'Medication', flag(conditionsText(m)) && 'Condition'].filter(Boolean) as string[],
    passportShort,
    checklistDone: e.checklist.filter((c) => c.done).length,
    checklistTotal: e.checklist.length,
    photoId: uploads.filter((u) => u.kind === 'photo').at(-1)?.id,
  }
}

export const FILTERS = [
  { key: 'all', label: 'Accepted' },
  { key: 'applicants', label: 'Applicants' },
  { key: 'overdue', label: 'Past Due' },
  { key: 'owing', label: 'Balance Owing' },
  { key: 'paid', label: 'Paid in Full' },
  { key: 'docs', label: 'Missing Documents' },
  { key: 'medical', label: 'Missing Medical Info' },
  { key: 'alerts', label: 'Medical Alerts' },
  { key: 'withdrawn', label: 'Withdrawn' },
] as const

export type FilterKey = (typeof FILTERS)[number]['key']

export function applyFilter(rows: StudentRow[], f: FilterKey, q = '') {
  const needle = q.trim().toLowerCase()
  return rows.filter((r) => {
    // Applicants and withdrawn students only show under their own filter, so they never skew the money or document counts.
    const wants = f === 'applicants' ? 'applicant' : f === 'withdrawn' ? 'withdrawn' : 'accepted'
    if (r.status !== wants) return false
    if (needle && !(r.name.toLowerCase().includes(needle) || r.guardians.some((g) => `${g.name} ${g.email}`.toLowerCase().includes(needle)))) return false
    switch (f) {
      case 'overdue': return r.isOverdue
      case 'owing': return r.balance > 0
      case 'paid': return r.balance === 0
      case 'docs': return r.docsMissing.length > 0
      case 'medical': return !r.medicalDone
      case 'alerts': return r.medicalAlerts.length > 0 || r.passportShort
      default: return true
    }
  })
}
