import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { audit } from '@/lib/portal/audit'
import { seasonForTrip, seasonDestinations, graduateEligible, passportUnlocked, hasStamp } from '@/lib/portal/passport'
import { unlockPassport, lockPassport, awardStamp, removeStamp, setGraduateMark, awardGraduate, revokeGraduate } from '@/lib/portal/passportActions'
import Passport from '@/app/portal/passport/Passport'
import StaffNav from '../../../StaffNav'

export const metadata: Metadata = { title: 'Student Passport' }

const MARKS: { key: 'conduct' | 'engagement' | 'attendance'; label: string }[] = [
  { key: 'conduct', label: 'No Conduct Issues' },
  { key: 'engagement', label: 'Engaged and Paid Attention' },
  { key: 'attendance', label: 'Attendance' },
]

export default async function StaffStudentPassport({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff()
  const { id } = await params
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e) notFound()
  const who = `${e.student.firstName} ${e.student.lastName}`
  await audit(staff, 'opened passport (staff)', who)

  const season = seasonForTrip(data.seasons, e.tripId)
  const dests = seasonDestinations(season, data.destinations ?? [])
  const collectable = dests.filter((d) => d.category !== 'finale')
  const unlocked = passportUnlocked(e)
  const back = `/staff/passport/student/${id}/`
  // A read-only copy with the graduate marks present, so the controls reflect saved state.
  const grad = e.passport?.graduate ?? { marks: { conduct: false, engagement: false, attendance: false }, awarded: false }
  const eligible = graduateEligible(grad.marks)
  const photo = (e.uploads ?? []).filter((u) => u.kind === 'photo').at(-1)

  return (
    <section className="ilpo-wrap">
      <StaffNav active="passport" email={staff} />
      <div className="ilpo-top">
        <span><Link href="/staff/passport/">&larr; Progress Roster</Link></span>
        <Link href={`/staff/students/${e.id}/`} className="ile-btn ile-btn--ghost ile-btn--sm">Student Record</Link>
      </div>
      <h1 className="ilpo-h1">{who}&apos;s Passport</h1>

      {/* Release switch */}
      <article className="ilpo-card">
        <h2 className="ilpo-h" style={{ marginTop: 0 }}>Family Access</h2>
        {unlocked ? (
          <>
            <p className="ilpo-small"><span className="ilpa-pill ilpa-pill--open">Unlocked</span> {e.student.firstName}&apos;s family can open the passport. Unlocked {e.passport?.unlockedAt?.slice(0, 10)}{e.passport?.unlockedBy ? ` by ${e.passport.unlockedBy}` : ''}.</p>
            <form action={lockPassport}>
              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value={back} />
              <button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Lock Again</button>
            </form>
          </>
        ) : (
          <>
            <p className="ilpo-small"><span className="ilpa-pill ilpa-pill--locked">Locked</span> The family cannot see the passport yet. Unlock it when {e.student.firstName} arrives in Ireland.</p>
            <form action={unlockPassport}>
              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value={back} />
              <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Unlock for {e.student.firstName}</button>
            </form>
          </>
        )}
      </article>

      {/* Award stamps by hand */}
      <article className="ilpo-card">
        <h2 className="ilpo-h" style={{ marginTop: 0 }}>Award a Stamp by Hand</h2>
        <p className="ilpo-small">For stops that are not scanned, or when there is no signal. This is the dependable way to give a stamp.</p>
        <div className="ilpa-roster">
          {collectable.map((d) => {
            const got = hasStamp(e, d.id)
            return (
              <div className="ilpa-dest" key={d.id}>
                <span className={`ilpa-dest-emblem ${d.tone ? `is-${d.tone}` : ''}`} aria-hidden="true">{d.art ?? '•'}</span>
                <span className="ilpa-dest-main"><b>{d.name}</b><span className="ilpa-cat">{d.category}</span></span>
                <span className="ilpa-dest-actions">
                  {got ? (
                    <form action={removeStamp}>
                      <input type="hidden" name="id" value={e.id} /><input type="hidden" name="destId" value={d.id} /><input type="hidden" name="back" value={back} />
                      <button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Collected &times;</button>
                    </form>
                  ) : (
                    <form action={awardStamp}>
                      <input type="hidden" name="id" value={e.id} /><input type="hidden" name="destId" value={d.id} /><input type="hidden" name="back" value={back} />
                      <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Award</button>
                    </form>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      </article>

      {/* ILE Graduate rubric */}
      <article className="ilpo-card">
        <h2 className="ilpo-h" style={{ marginTop: 0 }}>ILE Graduate Stamp <span className="ilpa-pill ilpa-pill--grad">Honor</span></h2>
        <p className="ilpo-small">The final stamp is earned, not automatic. All three marks must be checked before you can award it. Unticking one at any time holds it back.</p>
        <div className="ilpa-gchips">
          {MARKS.map((m) => (
            <span key={m.key} className={`ilpa-gchip${grad.marks[m.key] ? ' is-on' : ''}`}>
              <form action={setGraduateMark}>
                <input type="hidden" name="id" value={e.id} /><input type="hidden" name="mark" value={m.key} /><input type="hidden" name="on" value={grad.marks[m.key] ? '0' : '1'} /><input type="hidden" name="back" value={back} />
                <button type="submit">{grad.marks[m.key] ? '✓ ' : ''}{m.label}</button>
              </form>
            </span>
          ))}
        </div>
        <div style={{ marginTop: 14 }}>
          {grad.awarded ? (
            <form action={revokeGraduate}>
              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value={back} />
              <span className="ilpa-pill ilpa-pill--grad" style={{ marginRight: 10 }}>Awarded {grad.awardedAt?.slice(0, 10)}</span>
              <button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Take It Back</button>
            </form>
          ) : (
            <form action={awardGraduate}>
              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="back" value={back} />
              <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm" disabled={!eligible}>Award the ILE Graduate Stamp</button>
              {!eligible && <span className="ilpo-small" style={{ marginLeft: 10 }}>Check all three marks first.</span>}
            </form>
          )}
        </div>
      </article>

      {/* Read-only preview of what the family sees */}
      {season && (
        <article className="ilpo-card">
          <h2 className="ilpo-h" style={{ marginTop: 0 }}>Passport Preview</h2>
          <p className="ilpo-small">Exactly what {e.student.firstName}&apos;s family sees once the passport is unlocked.</p>
          <Passport enrollment={e} season={season} dests={dests} portraitSrc={photo ? `/portal/file/${photo.id}/` : undefined} />
        </article>
      )}
    </section>
  )
}
