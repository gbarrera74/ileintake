import type { Metadata } from 'next'
import Link from 'next/link'
import { read, isActive } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { seasonForTrip, seasonDestinations, passportProgress, passportUnlocked, graduateAwarded } from '@/lib/portal/passport'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Adventure Passport' }

// Staff home for the Adventure Passport: a live roster of every student's progress, plus links to
// set up the season, show a QR code, and award a stamp. Staff access is never gated by the unlock
// switch; that switch only controls what the student's family can see.

export default async function PassportRoster() {
  const staff = await requireStaff()
  const data = await read()
  const trip = data.trips[0]
  const season = seasonForTrip(data.seasons, trip?.id)
  const dests = seasonDestinations(season, data.destinations ?? [])
  const total = dests.filter((d) => d.category !== 'finale').length

  const rows = data.enrollments
    .filter((e) => e.tripId === trip?.id && isActive(e))
    .map((e) => {
      const { earned } = passportProgress(e, dests)
      return { e, earned, unlocked: passportUnlocked(e), grad: graduateAwarded(e) }
    })
    .sort((a, b) => `${a.e.student.lastName} ${a.e.student.firstName}`.localeCompare(`${b.e.student.lastName} ${b.e.student.firstName}`))

  const unlockedCount = rows.filter((r) => r.unlocked).length
  const gradCount = rows.filter((r) => r.grad).length
  const stampsGiven = rows.reduce((s, r) => s + r.earned, 0)

  return (
    <section className="ilpo-wrap ilpo-wrap--wide">
      <StaffNav active="passport" email={staff} />
      <header className="ilad-head">
        <div>
          <h1 className="ilpo-h1">Adventure Passport</h1>
          <p className="ilpo-muted">{season ? <>Season: <strong>{season.name}</strong>.</> : 'No season set up yet.'} Students collect a stamp at each stop; the ILE Team awards the final ILE Graduate stamp.</p>
        </div>
        <div className="ilad-head-actions">
          <Link href="/staff/passport/award/" className="ile-btn ile-btn--primary ile-btn--sm">Award a Stamp</Link>
          <Link href="/staff/passport/season/" className="ile-btn ile-btn--ghost ile-btn--sm">Destinations and Season</Link>
        </div>
      </header>

      <div className="ilad-stats">
        <div><span>Students</span><strong>{rows.length}</strong><em>On This Trip</em></div>
        <div><span>Unlocked</span><strong>{unlockedCount}/{rows.length}</strong><em>Can See Their Passport</em></div>
        <div><span>Stamps Collected</span><strong>{stampsGiven}</strong><em>Across All Students</em></div>
        <div><span>ILE Graduates</span><strong>{gradCount}</strong><em>Final Stamp Awarded</em></div>
      </div>

      <div className="ilpo-card">
        <h2 className="ilpo-h" style={{ marginTop: 0 }}>Student Progress</h2>
        <p className="ilpo-small">Each student&apos;s passport stays locked to their family until you unlock it on arrival. Tap a name to unlock, award stamps, or award the ILE Graduate stamp.</p>
        {rows.length ? (
          <div className="ilpa-roster">
            {rows.map(({ e, earned, unlocked, grad }) => {
              const pct = total ? Math.round((earned / total) * 100) : 0
              const photo = (e.uploads ?? []).filter((u) => u.kind === 'photo').at(-1)
              return (
                <div className="ilpa-rrow" key={e.id}>
                  <span className="ilpa-rav" aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private file, not for the public image cache */}
                    {photo ? <img src={`/portal/file/${photo.id}/`} alt="" /> : e.student.firstName.slice(0, 1)}
                  </span>
                  <span className="ilpa-rname">
                    <Link href={`/staff/passport/student/${e.id}/`}>{e.student.lastName}, {e.student.firstName}</Link>
                    <span>{e.guardians[0]?.name || e.guardians[0]?.email || 'No parent on file'}</span>
                  </span>
                  <span className="ilpa-bar" role="progressbar" aria-valuenow={earned} aria-valuemin={0} aria-valuemax={total} aria-label="Stamps collected"><i style={{ width: `${pct}%` }} /></span>
                  <span className="ilpa-rprog">{earned}/{total}</span>
                  <span className="ilpa-rbadges">
                    {grad && <span className="ilpa-pill ilpa-pill--grad">Graduate</span>}
                    <span className={`ilpa-pill ${unlocked ? 'ilpa-pill--open' : 'ilpa-pill--locked'}`}>{unlocked ? 'Unlocked' : 'Locked'}</span>
                  </span>
                </div>
              )
            })}
          </div>
        ) : <p className="ilpo-muted">No accepted students on this trip yet.</p>}
      </div>
    </section>
  )
}
