import type { Metadata } from 'next'
import Link from 'next/link'
import { read, paidTotal, balance, scheduleStatus, money } from '@/lib/portal/store'
import { requireAdmin } from '@/lib/portal/session'
import { createEnrollment } from '@/lib/portal/actions'

export const metadata: Metadata = { title: 'Admin' }

export default async function AdminHome() {
  await requireAdmin()
  const data = await read()
  const trip = data.trips[0]
  const rows = [...data.enrollments].sort((a, b) => a.student.lastName.localeCompare(b.student.lastName))
  const totals = rows.reduce((t, e) => ({ price: t.price + e.price, paid: t.paid + paidTotal(e), due: t.due + balance(e) }), { price: 0, paid: 0, due: 0 })
  const overdue = rows.filter((e) => scheduleStatus(e).some((s) => s.state === 'overdue')).length

  return (
    <section className="ilpo-wrap">
      <div className="ilpo-top">
        <span><Link href="/portal/">← Family view</Link></span>
        <Link href="/portal/admin/trip/" className="ile-btn ile-btn--ghost ile-btn--sm">Edit trip, itinerary &amp; contacts</Link>
      </div>
      <h1 className="ilpo-h1">{trip.name} — students</h1>

      <div className="ilpo-stats">
        <div><strong>{rows.length}</strong><span>Students</span></div>
        <div><strong>{money(totals.paid)}</strong><span>Collected</span></div>
        <div><strong>{money(totals.due)}</strong><span>Outstanding</span></div>
        <div><strong>{overdue}</strong><span>With a past-due payment</span></div>
      </div>

      <div className="ilpo-card">
        {rows.length ? (
          <table className="ilpo-table">
            <thead><tr><th>Student</th><th>Parent / guardian</th><th>Paid</th><th>Balance</th><th>Checklist</th><th /></tr></thead>
            <tbody>
              {rows.map((e) => {
                const late = scheduleStatus(e).some((s) => s.state === 'overdue')
                return (
                  <tr key={e.id}>
                    <td><strong>{e.student.lastName}, {e.student.firstName}</strong></td>
                    <td>{e.guardians.map((g) => g.name || g.email).join(', ')}</td>
                    <td>{money(paidTotal(e))}</td>
                    <td>{money(balance(e))}{late && <em className="ilpo-chip ilpo-chip--overdue">Past due</em>}</td>
                    <td>{e.checklist.filter((c) => c.done).length}/{e.checklist.length}</td>
                    <td className="ilpo-table-actions"><Link href={`/portal/admin/${e.id}/`}>Manage</Link> · <Link href={`/portal/?s=${e.id}`}>View as family</Link></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        ) : <p className="ilpo-muted">No students yet. Add the first one below.</p>}
      </div>

      <form action={createEnrollment} className="ilpo-card ilpo-form">
        <h2>Add a student</h2>
        <div className="ilpo-form-grid">
          <label>Student first name<input name="firstName" className="ilm-input" required /></label>
          <label>Student last name<input name="lastName" className="ilm-input" required /></label>
          <label>Student email (optional)<input name="studentEmail" type="email" className="ilm-input" /></label>
          <label>Program price ($)<input name="price" className="ilm-input" defaultValue="6550" inputMode="decimal" /></label>
          <label>Parent / guardian 1 name<input name="g1Name" className="ilm-input" /></label>
          <label>Parent / guardian 1 email<input name="g1Email" type="email" className="ilm-input" required /></label>
          <label>Parent / guardian 2 name<input name="g2Name" className="ilm-input" /></label>
          <label>Parent / guardian 2 email<input name="g2Email" type="email" className="ilm-input" /></label>
        </div>
        <p className="ilpo-small">The payment schedule ($600 deposit, $1,000 by March 1, balance by June 1) and checklist are filled in automatically — you can adjust them on the next screen. Early-bird price is $6,050.</p>
        <button type="submit" className="ile-btn ile-btn--primary">Add student</button>
      </form>
    </section>
  )
}
