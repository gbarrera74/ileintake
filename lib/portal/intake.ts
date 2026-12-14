import 'server-only'
import { update, newId, defaultSchedule, DEFAULT_CHECKLIST } from './store'
import { normEmail } from './session'
import type { Enrollment, Guardian, Profile } from './types'

// Applications submitted on the website (/apply) land in the staff dashboard's
// Applications tab as applicants: tracked, but unable to sign in until staff
// approve them. Everything the dashboard can use is read from the form (name,
// birthdate, gender, grade, school, address, phones, parents, T-shirt size…);
// the full application is kept with the record for staff to read.

const DEFAULT_PRICE = 655000

export function fromApplication(a: Record<string, string>): Pick<Enrollment, 'student' | 'guardians' | 'profile'> & { staffNotes?: string } {
  const profile: Profile = {
    program: 'ILE',
    middleName: a.middleName || undefined,
    sex: a.gender || undefined,
    birthdate: /^\d{4}-\d{2}-\d{2}$/.test(a.dateOfBirth ?? '') ? a.dateOfBirth : undefined,
    grade: a.currentGrade || undefined,
    school: a.school || undefined,
    street: a.address || undefined,
    city: a.city || undefined,
    state: a.state || undefined,
    zip: a.zip || undefined,
    studentPhone: a.cellPhone || undefined,
    livesWith: a.custody || undefined,
    shirt: a.tshirtSize || undefined,
    canBike: a.rideBike || undefined,
    funFact: a.funFacts || undefined,
  }
  const guardians: Guardian[] = [1, 2]
    .map((n) => ({
      name: [a[`guardian${n}FirstName`], a[`guardian${n}LastName`]].filter(Boolean).join(' '),
      email: normEmail(a[`guardian${n}Email`] ?? ''),
      phone: a[`guardian${n}Phone`] || undefined,
      relation: `Guardian ${n}`,
    }))
    .filter((g) => g.name || g.email)
  const notes = [dietNote(a), heardNote(a)].filter(Boolean)
  return {
    student: { firstName: a.firstName ?? '', lastName: a.lastName ?? '', email: normEmail(a.email ?? '') || undefined },
    guardians,
    profile,
    staffNotes: notes.join('\n') || undefined,
  }
}

const dietNote = (a: Record<string, string>) => (a.diet ? `Diet (from application): ${a.diet}` : '')
const heardNote = (a: Record<string, string>) => (a.heardAbout ? `Heard about ILE: ${a.heardAbout}` : '')

/**
 * Puts corrected answers on the application and carries the same corrections over to the
 * student record (sign-in emails, birthdate, parents…). Only what this edit changed is
 * carried over, so anything staff already updated on the student record stays as it is.
 */
export function editApplication(e: Enrollment, answers: Record<string, string>, by: string) {
  if (!e.application) return
  const was = fromApplication(e.application.answers)
  const now = fromApplication(answers)

  for (const k of ['firstName', 'lastName', 'email'] as const) {
    if (was.student[k] !== now.student[k]) Object.assign(e.student, { [k]: now.student[k] })
  }
  const profile: Profile = { ...e.profile }
  for (const k of Object.keys(now.profile ?? {}) as (keyof Profile)[]) {
    if (was.profile?.[k] !== now.profile?.[k]) profile[k] = now.profile?.[k]
  }
  e.profile = profile

  // Find each guardian's entry before changing any, in case one edit swaps their details.
  const guardians = [...e.guardians]
  const pairs = [1, 2].map((n) => {
    const relation = `Guardian ${n}`
    const a = was.guardians.find((g) => g.relation === relation)
    const b = now.guardians.find((g) => g.relation === relation)
    return { a, b, at: -1 }
  })
  const tests: ((g: Guardian, a: Guardian) => boolean)[] = [
    (g, a) => g.name === a.name && g.email === a.email,
    (g, a) => Boolean(a.email) && g.email === a.email,
    (g, a) => Boolean(a.name) && g.name === a.name,
    (g, a) => g.relation === a.relation,
  ]
  // Strongest match first for both, so parents who share an email aren't mixed up.
  for (const same of tests) {
    for (const p of pairs) {
      if (p.at === -1 && p.a) p.at = guardians.findIndex((g, i) => same(g, p.a!) && !pairs.some((q) => q.at === i))
    }
  }
  const removed = new Set<number>()
  for (const { a, b, at } of pairs) {
    if (!a && b) guardians.push(b)
    else if (a && !b) { if (at !== -1) removed.add(at) }
    else if (a && b && at !== -1) {
      const g = { ...guardians[at] }
      if (a.name !== b.name) g.name = b.name
      if (a.email !== b.email) g.email = b.email
      if (a.phone !== b.phone) g.phone = b.phone
      guardians[at] = g
    }
  }
  e.guardians = guardians.filter((_, i) => !removed.has(i))

  for (const note of [dietNote, heardNote]) {
    const before = note(e.application.answers)
    const after = note(answers)
    if (before === after) continue
    const lines = (e.staffNotes ?? '').split('\n')
    const at = before ? lines.indexOf(before) : -1
    if (at !== -1) lines.splice(at, 1, ...(after ? [after] : []))
    else if (!before) lines.push(after)
    e.staffNotes = lines.join('\n').trim() || undefined
  }

  e.application = { ...e.application, answers, editedAt: new Date().toISOString(), editedBy: by }
}

/**
 * Saves a website application as an applicant. If the same student is already in
 * the dashboard as an applicant (e.g. imported, or applied twice), the application
 * is attached to that record instead of creating a duplicate.
 */
export async function saveApplication(answers: Record<string, string>): Promise<string> {
  const now = new Date().toISOString()
  const base = fromApplication(answers)
  return update((d) => {
    const key = `${base.student.firstName} ${base.student.lastName}`.trim().toLowerCase()
    const existing = d.enrollments.find((e) => (e.status ?? 'accepted') === 'applicant' && `${e.student.firstName} ${e.student.lastName}`.trim().toLowerCase() === key)
    if (existing) {
      existing.application = { submittedAt: now, answers }
      existing.student = { ...existing.student, ...base.student, email: base.student.email ?? existing.student.email }
      existing.guardians = base.guardians.length ? base.guardians : existing.guardians
      existing.profile = { ...existing.profile, ...Object.fromEntries(Object.entries(base.profile ?? {}).filter(([, v]) => v)) }
      const c = existing.checklist.find((x) => x.key === 'application')
      if (c) { c.done = true; c.doneAt = now.slice(0, 10) }
      return existing.id
    }
    const id = newId()
    d.enrollments.push({
      id,
      tripId: d.trips[0].id,
      ...base,
      price: DEFAULT_PRICE,
      schedule: defaultSchedule(DEFAULT_PRICE),
      payments: [],
      checklist: DEFAULT_CHECKLIST.map((c) => ({ ...c, done: c.key === 'application', doneAt: c.key === 'application' ? now.slice(0, 10) : undefined })),
      uploads: [],
      status: 'applicant',
      application: { submittedAt: now, answers },
      createdAt: now,
    })
    return id
  })
}
