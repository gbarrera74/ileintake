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
  const notes = [a.diet && `Diet (from application): ${a.diet}`, a.heardAbout && `Heard about ILE: ${a.heardAbout}`].filter(Boolean)
  return {
    student: { firstName: a.firstName ?? '', lastName: a.lastName ?? '', email: normEmail(a.email ?? '') || undefined },
    guardians,
    profile,
    staffNotes: notes.join('\n') || undefined,
  }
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
