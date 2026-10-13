import 'server-only'
import { redirect } from 'next/navigation'
import { read } from './store'
import { requireEmail, isAdmin, canAccess } from './session'

/** For family pages: the signed-in email plus the student they asked for (?s=) that they may see. */
export async function loadEnrollment(s?: string) {
  const email = await requireEmail()
  const data = await read()
  const admin = isAdmin(email)
  const mine = data.enrollments.filter((e) => canAccess(email, e))
  const e = mine.find((x) => x.id === s) ?? (admin ? undefined : mine[0])
  if (!e) redirect('/portal/')
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  return { email, admin, e, trip }
}
