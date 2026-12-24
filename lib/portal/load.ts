import 'server-only'
import { redirect } from 'next/navigation'
import { read } from './store'
import { requireFamily, isFamilyOf, sessionEmail } from './session'
import type { Enrollment } from './types'

/** For family pages: the signed-in family email plus the student they asked for (?s=) on their own enrollments.
 *  `next` is the page to come back to if they have to sign in first.
 *
 *  Staff preview (?preview=1 with a staff session): the same pages, read-only, so staff can see exactly
 *  what families see. The student is shown BLANK (no answers, medical, passport or uploads), so the
 *  preview never shows private details; families' answers stay on the Staff student page. */
export async function loadEnrollment(s?: string, next?: string, preview?: string) {
  if (preview === '1') {
    const staff = await sessionEmail('staff')
    if (!staff) redirect('/login/?as=staff')
    const data = await read()
    const real = data.enrollments.find((x) => x.id === s)
    const base = real ?? data.enrollments[0]
    const trip = data.trips.find((t) => t.id === base?.tripId) ?? data.trips[0]
    const e = {
      ...(base ?? {}),
      id: real?.id ?? 'sample',
      tripId: trip.id,
      student: real ? { firstName: real.student.firstName, lastName: real.student.lastName } : { firstName: 'your student', lastName: '' },
      guardians: [],
      profile: undefined,
      medical: undefined,
      online: undefined,
      uploads: [],
      payments: [],
      checkNotices: [],
    } as unknown as Enrollment
    return { email: staff, e, trip, mine: [e], preview: true as const }
  }
  const email = await requireFamily(next)
  const data = await read()
  const mine = data.enrollments.filter((e) => isFamilyOf(email, e))
  const e = mine.find((x) => x.id === s) ?? mine[0]
  if (!e) redirect('/portal/')
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  return { email, e, trip, mine, preview: false as const }
}

/** Query string for links between family pages, keeping staff preview on. */
export const qs = (id: string, preview: boolean) => `?s=${id}${preview ? '&preview=1' : ''}`
