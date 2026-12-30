import type { Metadata } from 'next'
import Link from 'next/link'
import { read, ageAt } from '@/lib/portal/store'
import { requireStaff, isOwner } from '@/lib/portal/session'
import { deleteEnrollment } from '@/lib/portal/actions'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Applications' }

const when = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export default async function Applications({ searchParams }: { searchParams: Promise<{ err?: string; deleted?: string }> }) {
  const email = await requireStaff()
  const { err, deleted } = await searchParams
  const data = await read()
  const owner = isOwner(data, email)
  const trip = data.trips[0]
  const fromWebsite = data.enrollments.filter((e) => e.application).sort((a, b) => b.application!.submittedAt.localeCompare(a.application!.submittedAt))
  const waiting = fromWebsite.filter((e) => (e.status ?? 'accepted') === 'applicant')
  const decided = fromWebsite.filter((e) => e.review).slice(0, 50)

  const Row = ({ e }: { e: (typeof fromWebsite)[number] }) => {
    const p = e.profile ?? {}
    const age = ageAt(p.birthdate, trip.departs)
    return (
      <tr>
        <td><Link href={`/staff/applications/${e.id}/`} className="ilad-name">{e.student.lastName}, {e.student.firstName}</Link><span className="ilad-sub">{[p.grade && `Grade ${p.grade}`, age !== undefined && `Age ${age}`, p.sex, [p.city, p.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span></td>
        <td><span className="ilad-sub">{e.guardians.map((g) => g.name).filter(Boolean).join(', ') || '-'}</span></td>
        <td>{when(e.application!.submittedAt)}</td>
        <td>
          {e.review ? <em className={`ilpo-chip ${e.review.decision === 'approved' ? 'ilpo-chip--paid' : 'ilpo-chip--overdue'}`}>{e.review.decision === 'approved' ? 'Approved' : 'Not Accepted'}</em> : <Link href={`/staff/applications/${e.id}/`} className="ile-btn ile-btn--primary ile-btn--sm">Review</Link>}
          {owner && (
            <details className="ilad-delete">
              <summary className="ilpo-linkbtn">Delete</summary>
              <form action={deleteEnrollment}>
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="back" value="applications" />
                <p className="ilpo-small">Permanently removes {e.student.firstName} {e.student.lastName} and their records. Type DELETE to confirm.</p>
                <input name="confirm" className="ilm-input" placeholder="DELETE" aria-label={`Type DELETE to remove ${e.student.firstName} ${e.student.lastName}`} autoComplete="off" required />
                <button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Delete Student</button>
              </form>
            </details>
          )}
        </td>
      </tr>
    )
  }

  return (
    <section className="ilpo-wrap">
      <StaffNav active="applications" email={email} />
      <div className="ilpo-top" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h1 className="ilpo-h1" style={{ margin: 0 }}>Applications</h1>
        <Link href="/staff/applications/new/" className="ile-btn ile-btn--primary ile-btn--sm">Add Application</Link>
      </div>
      {err && <div className="ilpo-alert" role="alert">{err}</div>}
      {deleted && <div className="ilpo-success" role="status">Deleted {deleted}.</div>}
      <p className="ilpo-muted">Every application submitted on the website lands here, and Staff get an e-mail with a link. Approving one turns on the family&apos;s dashboard and sends the congratulations e-mail with their next steps. An application that came in by e-mail or on paper can be added with the button above.</p>

      <div className="ilpo-card">
        <h2>Waiting for a Decision <span className="ilpo-count-small">{waiting.length}</span></h2>
        {waiting.length ? (
          <div className="ilad-table-wrap">
            <table className="ilpo-table ilad-table">
              <thead><tr><th>Student</th><th>Parents</th><th>Submitted</th><th><span className="ilpo-sr">Action</span></th></tr></thead>
              <tbody>{waiting.map((e) => <Row key={e.id} e={e} />)}</tbody>
            </table>
          </div>
        ) : <p className="ilpo-muted">No new applications. They appear here as soon as a family submits the form at irishlifeexperience.com/apply.</p>}
      </div>

      {decided.length > 0 && (
        <div className="ilpo-card">
          <h2>Decided</h2>
          <div className="ilad-table-wrap">
            <table className="ilpo-table ilad-table">
              <thead><tr><th>Student</th><th>Parents</th><th>Submitted</th><th>Decision</th></tr></thead>
              <tbody>{decided.map((e) => <Row key={e.id} e={e} />)}</tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
