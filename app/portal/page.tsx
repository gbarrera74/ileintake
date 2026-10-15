import type { Metadata } from 'next'
import { read } from '@/lib/portal/store'
import { requireFamily, isFamilyOf } from '@/lib/portal/session'
import { stripeEnabled, recordCheckoutSession } from '@/lib/portal/stripe'
import FamilyDashboard, { Topbar } from './FamilyDashboard'

export const metadata: Metadata = { title: 'Your Trip' }

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ s?: string; paid?: string }> }) {
  const email = await requireFamily()
  const { s, paid } = await searchParams

  let justPaid: false | 'recorded' | 'processing' = false
  if (paid && stripeEnabled()) {
    try {
      const r = await recordCheckoutSession(paid)
      justPaid = r === 'none' ? false : r
    } catch { justPaid = 'recorded' /* the webhook will still record it */ }
  }

  const data = await read()
  const mine = data.enrollments.filter((e) => isFamilyOf(email, e))
  const enrollment = mine.find((e) => e.id === s) ?? mine[0]

  if (!enrollment) {
    return (
      <section className="ilpo-wrap">
        <Topbar email={email} />
        <div className="ilpo-card ilpo-empty">
          <h1>Welcome!</h1>
          <p>We couldn&apos;t find an enrollment for <strong>{email}</strong> yet. If you&apos;ve just been accepted, the ILE team will connect your account shortly — or call 855-IRISH-LIFE.</p>
        </div>
      </section>
    )
  }

  const trip = data.trips.find((t) => t.id === enrollment.tripId) ?? data.trips[0]
  return <FamilyDashboard enrollment={enrollment} trip={trip} siblings={mine} email={email} justPaid={justPaid} />
}
