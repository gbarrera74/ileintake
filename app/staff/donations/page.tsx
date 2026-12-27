import type { Metadata } from 'next'
import Link from 'next/link'
import { read, money, statusOf } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { saveDonation, deleteDonation } from '@/lib/portal/actions'
import StaffNav from '../StaffNav'
import type { Donation } from '@/lib/portal/types'

export const metadata: Metadata = { title: 'Donations' }

export default async function Donations({ searchParams }: { searchParams: Promise<{ saved?: string; edit?: string }> }) {
  const email = await requireStaff()
  const { saved, edit } = await searchParams
  const data = await read()
  const list = [...(data.donations ?? [])].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  const students = data.enrollments.filter((e) => statusOf(e) !== 'withdrawn').sort((a, b) => `${a.student.lastName} ${a.student.firstName}`.localeCompare(`${b.student.lastName} ${b.student.firstName}`))
  const nameOf = (id?: string) => { const e = data.enrollments.find((x) => x.id === id); return e ? `${e.student.firstName} ${e.student.lastName}` : '' }
  const total = list.reduce((a, d) => a + d.amount, 0)
  const applied = list.filter((d) => d.enrollmentId).reduce((a, d) => a + d.amount, 0)
  const editing = list.find((d) => d.id === edit)

  return (
    <section className="ilpo-wrap">
      <StaffNav active="donations" email={email} />
      <header className="ilad-head">
        <div>
          <h1 className="ilpo-h1">Donations and Scholarships</h1>
          <p className="ilpo-muted">Gifts from societies, divisions and individuals. Apply one to a student and it shows on their account as a scholarship payment.</p>
        </div>
        <div className="ilad-head-actions">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download; Link would prefetch it */}
          <a href="/staff/export/donations/" className="ile-btn ile-btn--ghost ile-btn--sm">Download Donations (CSV)</a>
        </div>
      </header>
      {saved && <div className="ilpo-success" role="status">Saved.</div>}

      <div className="ilad-stats ilad-stats--3">
        <div><span>Total Donated</span><strong>{money(total)}</strong><em>{list.length} {list.length === 1 ? 'gift' : 'gifts'}.</em></div>
        <div><span>Applied to Students</span><strong>{money(applied)}</strong><em>{list.filter((d) => d.enrollmentId).length} scholarships.</em></div>
        <div><span>Not Yet Applied</span><strong>{money(total - applied)}</strong><em>Available for scholarships.</em></div>
      </div>

      <div className="ilpo-card">
        {list.length ? (
          <div className="ilad-table-wrap">
            <table className="ilpo-table ilad-table">
              <thead><tr><th>Date</th><th>From</th><th>Contact</th><th>Amount</th><th>Applied to</th><th><span className="ilpo-sr">Actions</span></th></tr></thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.id}>
                    <td>{d.date}</td>
                    <td><strong>{d.organization || [d.firstName, d.lastName].filter(Boolean).join(' ') || '-'}</strong>{d.organization && (d.firstName || d.lastName) ? <span className="ilad-sub">{[d.firstName, d.lastName].filter(Boolean).join(' ')}</span> : null}{d.note && <span className="ilad-sub">{d.note}</span>}</td>
                    <td><span className="ilad-sub">{[d.email, d.phone, d.address].filter(Boolean).join(' · ') || '-'}</span></td>
                    <td><strong className="ilad-num">{money(d.amount)}</strong></td>
                    <td>{d.enrollmentId ? <Link href={`/staff/students/${d.enrollmentId}/`}>{nameOf(d.enrollmentId) || 'Removed student'}</Link> : <span className="ilpo-muted">-</span>}</td>
                    <td className="ilpo-table-actions">
                      <Link href={`/staff/donations/?edit=${d.id}#donation-form`}>Edit</Link>
                      <form action={deleteDonation}><input type="hidden" name="id" value={d.id} /><button type="submit" className="ilpo-linkbtn">Remove</button></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ilpo-muted">No donations yet. Add one below, or import the Donations tab from your spreadsheet.</p>}
      </div>

      <DonationForm d={editing} students={students.map((e) => ({ id: e.id, name: `${e.student.lastName}, ${e.student.firstName}` }))} />
    </section>
  )
}

function DonationForm({ d, students }: { d?: Donation; students: { id: string; name: string }[] }) {
  return (
    <form action={saveDonation} className="ilpo-card ilpo-form" id="donation-form" key={d?.id ?? 'new'}>
      <h2>{d ? 'Edit donation' : 'Add a donation'}</h2>
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="ilpo-form-grid">
        <label className="ilpo-span2">Organization / program (E.g. Ancient Order of Hibernians, J.F.K. Division)<input name="organization" className="ilm-input" defaultValue={d?.organization ?? ''} /></label>
        <label>Contact First Name<input name="firstName" className="ilm-input" defaultValue={d?.firstName ?? ''} /></label>
        <label>Contact Last Name<input name="lastName" className="ilm-input" defaultValue={d?.lastName ?? ''} /></label>
        <label>E-mail<input name="email" type="email" className="ilm-input" defaultValue={d?.email ?? ''} /></label>
        <label>Phone<input name="phone" className="ilm-input" defaultValue={d?.phone ?? ''} /></label>
        <label className="ilpo-span2">Address<input name="address" className="ilm-input" defaultValue={d?.address ?? ''} /></label>
        <label>Amount ($)<input name="amount" className="ilm-input" inputMode="decimal" required defaultValue={d ? (d.amount / 100).toFixed(2) : ''} /></label>
        <label>Date Received<input name="date" type="date" className="ilm-input" defaultValue={d?.date ?? ''} /></label>
        <label className="ilpo-span2">Apply to a Student (Optional; shows on their account as a scholarship payment)
          <select name="enrollmentId" className="ilm-input" defaultValue={d?.enrollmentId ?? ''}>
            <option value="">Not applied to a student</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="ilpo-span2">Note (Optional)<input name="note" className="ilm-input" defaultValue={d?.note ?? ''} placeholder="e.g. AOH scholarship candidate" /></label>
      </div>
      <div className="ilad-head-actions">
        <button type="submit" className="ile-btn ile-btn--primary">{d ? 'Save changes' : 'Add donation'}</button>
        {d && <Link href="/staff/donations/" className="ile-btn ile-btn--ghost">Cancel</Link>}
      </div>
    </form>
  )
}
