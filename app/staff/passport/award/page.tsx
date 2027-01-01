import type { Metadata } from 'next'
import Link from 'next/link'
import { read, isActive } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { seasonForTrip, seasonDestinations } from '@/lib/portal/passport'
import { awardStampGroup } from '@/lib/portal/passportActions'
import StaffNav from '../../StaffNav'

export const metadata: Metadata = { title: 'Award a Stamp' }

// Award a stamp by hand to a whole group or a chosen set of students, for stops that are not scanned
// (a workshop, a class) or when there is no signal. The dependable fallback to the QR scan. To award
// a single student, their own passport page has the same controls.

export default async function AwardByHand({ searchParams }: { searchParams: Promise<{ done?: string; d?: string }> }) {
  const staff = await requireStaff()
  const { done, d } = await searchParams
  const data = await read()
  const trip = data.trips[0]
  const season = seasonForTrip(data.seasons, trip?.id)
  const dests = seasonDestinations(season, data.destinations ?? []).filter((x) => x.category !== 'finale' && !x.retired)
  const students = data.enrollments
    .filter((e) => e.tripId === trip?.id && isActive(e))
    .sort((a, b) => `${a.student.lastName} ${a.student.firstName}`.localeCompare(`${b.student.lastName} ${b.student.firstName}`))
  const selected = dests.find((x) => x.id === d) ?? dests[0]

  return (
    <section className="ilpo-wrap">
      <StaffNav active="passport" email={staff} />
      <div className="ilpo-top"><span><Link href="/staff/passport/">&larr; Progress Roster</Link></span></div>
      <h1 className="ilpo-h1">Award a Stamp</h1>
      {done && <div className="ilpo-success" role="status">Stamp awarded to {done} student{done === '1' ? '' : 's'}.</div>}

      {!dests.length || !students.length ? (
        <article className="ilpo-card"><p className="ilpo-muted">{!students.length ? 'No accepted students on this trip yet.' : 'No stamps in the season yet. Add some under Destinations and Season.'}</p></article>
      ) : (
        <form action={awardStampGroup}>
          <article className="ilpo-card">
            <h2 className="ilpo-h" style={{ marginTop: 0 }}>Which Stamp</h2>
            <label className="ilpo-sr" htmlFor="ilpa-dest">Stamp</label>
            <select id="ilpa-dest" name="destId" className="ilm-input" defaultValue={selected?.id}>
              {dests.map((x) => <option key={x.id} value={x.id}>{x.art ?? ''} {x.name} ({x.category})</option>)}
            </select>
            <div style={{ marginTop: 14 }}>
              <button type="submit" name="mode" value="all" className="ile-btn ile-btn--primary">Award to All {students.length} Students</button>
            </div>
          </article>

          <article className="ilpo-card">
            <h2 className="ilpo-h" style={{ marginTop: 0 }}>Or Pick Students</h2>
            <p className="ilpo-small">Check the students who took part, then award to just them. Students who already have the stamp are skipped, so awarding twice is safe.</p>
            <div className="ilpo-check ilpo-check--cols">
              {students.map((e) => (
                <label key={e.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0' }}>
                  <input type="checkbox" name="ids" value={e.id} />
                  <span>{e.student.lastName}, {e.student.firstName}</span>
                </label>
              ))}
            </div>
            <div style={{ marginTop: 14 }}>
              <button type="submit" name="mode" value="pick" className="ile-btn ile-btn--primary ile-btn--sm">Award to Checked Students</button>
            </div>
          </article>
        </form>
      )}
    </section>
  )
}
