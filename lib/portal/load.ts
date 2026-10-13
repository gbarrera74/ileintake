import 'server-only'
import { redirect } from 'next/navigation'
import { read } from './store'
import { requireFamily, isFamilyOf } from './session'

/** For family pages: the signed-in family email plus the student they asked for (?s=) on their own enrollments. */
export async function loadEnrollment(s?: string) {
  const email = await requireFamily()
  const data = await read()
  const mine = data.enrollments.filter((e) => isFamilyOf(email, e))
  const e = mine.find((x) => x.id === s) ?? mine[0]
  if (!e) redirect('/portal/')
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  return { email, e, trip, mine }
}
