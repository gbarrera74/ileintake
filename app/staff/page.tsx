import type { Metadata } from 'next'
import Link from 'next/link'
import { read, money, isoToday, daysUntil } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { createEnrollment, loadSampleFamilies, clearAllStudents } from '@/lib/portal/actions'
import { testMode } from '@/lib/portal/testmode'
import { openAlerts } from '@/lib/portal/stripe'
import { studentRow, applyFilter, FILTERS, type FilterKey } from '@/lib/portal/overview'
import { parts } from '@/lib/program'
import StaffNav from './StaffNav'

export const metadata: Metadata = { title: 'Management' }

const short = (iso: string) => { const p = parts(iso); return `${p.month.slice(0, 3)} ${p.day}` }

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ f?: string; q?: string }> }) {
  const email = await requireStaff()
  const { f = 'all', q = '' } = await searchParams
  const filter = (FILTERS.some((x) => x.key === f) ? f : 'all') as FilterKey
  const data = await read()
  const trip = data.trips[0]
  const today = isoToday()
  const rows = data.enrollments.map((e) => studentRow(e, data.trips.find((t) => t.id === e.tripId) ?? trip, today)).sort((a, b) => a.sortName.localeCompare(b.sortName))
  const shown = applyFilter(rows, filter, q)
  const active = rows.filter((r) => r.active)

  const sum = (fn: (r: (typeof rows)[number]) => number) => active.reduce((s, r) => s + fn(r), 0)
  const totalPrice = sum((r) => r.price)
  const collected = sum((r) => r.paid)
  const outstanding = sum((r) => r.balance)
  const pastDue = active.filter((r) => r.isOverdue)
  const dueSoon = sum((r) => (r.next && r.next.state !== 'overdue' && daysUntil(r.next.due, today) <= 30 ? r.next.remaining : 0))
  const count = (k: FilterKey) => applyFilter(rows, k).length
  const toGo = daysUntil(trip.departs, today)

  return (
    <section className="ilpo-wrap">
      <StaffNav active="students" email={email} />

      <header className="ilad-head">
        <div>
          <h1 className="ilpo-h1">{trip.name}</h1>
          <p className="ilpo-muted">{active.length} accepted · {count('applicants')} {count('applicants') === 1 ? 'applicant' : 'applicants'}{count('withdrawn') ? ` · ${count('withdrawn')} withdrawn` : ''} · {toGo > 0 ? `${toGo} days until departure` : toGo === 0 ? 'Departs today' : 'Trip underway or complete'}</p>
        </div>
        <div className="ilad-head-actions">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download; Link would prefetch it */}
          <a href="/staff/export/tracker/" className="ile-btn ile-btn--ghost ile-btn--sm">Download applicant spreadsheet (CSV)</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download; Link would prefetch it */}
          <a href="/staff/export/students/" className="ile-btn ile-btn--ghost ile-btn--sm">Download student list (CSV)</a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download; Link would prefetch it */}
          <a href="/staff/export/roster/" className="ile-btn ile-btn--ghost ile-btn--sm">Download travel roster (CSV)</a>
        </div>
      </header>

      {data.enrollments.filter((e) => openAlerts(e).length > 0).map((e) => (
        <div key={e.id} className="ilpo-alert" role="alert">
          <Link href={`/staff/students/${e.id}/`}><strong>{e.student.firstName} {e.student.lastName}</strong></Link>: {openAlerts(e).length} payment {openAlerts(e).length === 1 ? 'alert needs' : 'alerts need'} a look (failed bank payment, refund or dispute).
        </div>
      ))}

      <div className="ilad-stats">
        <div><span>Collected</span><strong>{money(collected)}</strong><em>{totalPrice ? Math.round((collected / totalPrice) * 100) : 0}% of {money(totalPrice)}</em></div>
        <div><span>Outstanding</span><strong>{money(outstanding)}</strong><em>{count('owing')} families with a balance</em></div>
        <div className={pastDue.length ? 'is-bad' : ''}><span>Past due</span><strong>{money(sum((r) => r.overdueAmount))}</strong><em>{pastDue.length} {pastDue.length === 1 ? 'family' : 'families'}</em></div>
        <div><span>Due in the next 30 days</span><strong>{money(dueSoon)}</strong><em>Upcoming installments</em></div>
        <div><span>Documents complete</span><strong>{active.length - count('docs')}/{active.length}</strong><em>Forms, passport, photo, insurance</em></div>
        <div><span>Medical info in</span><strong>{active.length - count('medical')}/{active.length}</strong><em>{count('alerts')} with alerts to review</em></div>
      </div>

      <div className="ilpo-card">
        <form className="ilad-filters" action="/staff/" method="get">
          <div className="ilb-chips ilad-chips" role="group" aria-label="Filter students">
            {FILTERS.map((x) => (
              <Link key={x.key} href={`/staff/?f=${x.key}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={`ilb-chip${x.key === filter ? ' is-active' : ''}`}>
                {x.label}<span className="ilb-chip-n">{count(x.key)}</span>
              </Link>
            ))}
          </div>
          <input type="hidden" name="f" value={filter} />
          <label className="ilpo-sr" htmlFor="ilad-q">Search students or parents</label>
          <input id="ilad-q" name="q" type="search" className="ilm-input ilad-search" placeholder="Search name or parent email" defaultValue={q} />
        </form>

        {shown.length ? (
          <div className="ilad-table-wrap">
            <table className="ilpo-table ilad-table">
              <thead>
                <tr><th>Student</th><th>Payments</th><th>Next payment</th><th>Documents</th><th>Medical</th><th><span className="ilpo-sr">Actions</span></th></tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.e.id}>
                    <td>
                      <div className="ilad-student">
                        <span className="ilad-initial" aria-hidden="true">{r.e.student.firstName.slice(0, 1)}{r.e.student.lastName.slice(0, 1)}</span>
                        <div>
                          <Link href={`/staff/students/${r.e.id}/`} className="ilad-name">{r.e.student.lastName}, {r.e.student.firstName}</Link>
                          {r.status === 'withdrawn' && <em className="ilpo-chip ilpo-chip--overdue">Withdrawn</em>}
                          {r.status === 'applicant' && <em className="ilpo-chip ilpo-chip--due">Applicant</em>}
                          {r.active && !r.e.welcomeSentAt && <em className="ilpo-chip ilpo-chip--due">Welcome email not sent</em>}
                          {(r.e.checkNotices ?? []).some((c) => !c.receivedAt) && <em className="ilpo-chip ilpo-chip--partial">Check on the way</em>}
                          {(r.e.profile?.program || r.e.profile?.grade || r.age) && <span className="ilad-sub">{[r.e.profile?.program, r.e.profile?.grade && `Grade ${r.e.profile.grade}`, r.age && `Age ${r.age}`].filter(Boolean).join(' · ')}</span>}
                          <span className="ilad-sub">{r.guardians.map((g) => testMode() ? `${g.name} · ${g.email}` : g.name || g.email).join(', ') || 'No guardian email'}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="ilad-money"><strong>{money(r.paid)}</strong><span> of {money(r.price)}</span></div>
                      <div className="ilad-mini" aria-hidden="true"><span style={{ width: `${r.price ? Math.min(100, (r.paid / r.price) * 100) : 0}%` }} /></div>
                    </td>
                    <td>
                      {r.balance === 0 ? <em className="ilpo-chip ilpo-chip--paid">Paid in full</em>
                        : r.next ? <><strong className="ilad-num">{money(r.next.remaining)}</strong> <span className="ilad-sub">due {short(r.next.due)}</span> <em className={`ilpo-chip ilpo-chip--${r.next.state}`}>{r.next.state === 'overdue' ? 'Past due' : r.next.state === 'partial' ? 'Part paid' : 'Upcoming'}</em></>
                        : null}
                    </td>
                    <td>
                      <strong className="ilad-num">{r.docsDone}/{r.docs.length}</strong>
                      {r.docsMissing.length > 0 && <span className="ilad-sub">Missing: {r.docsMissing.join(', ')}</span>}
                    </td>
                    <td>
                      {r.medicalDone ? <em className="ilpo-chip ilpo-chip--paid">Received</em> : <em className="ilpo-chip ilpo-chip--partial">Needed</em>}
                      {r.medicalAlerts.map((a) => <em key={a} className="ilpo-chip ilpo-chip--overdue">{a}</em>)}
                      {r.passportShort && <em className="ilpo-chip ilpo-chip--overdue">Passport expiry</em>}
                    </td>
                    <td className="ilpo-table-actions"><Link href={`/staff/students/${r.e.id}/`}>Manage</Link><br /><Link href={`/staff/students/${r.e.id}/preview/`}>Family view</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ilpo-muted">{rows.length ? 'No students match this filter.' : 'No students yet. Add the first one below.'}</p>}
      </div>

      {testMode() && (
        <div className="ilpo-card ilad-test">
          <h2>Test site tools</h2>
          <p className="ilpo-small" style={{ marginTop: 0 }}>Only on the test site. Sample families use made-up <code>.test</code> emails. To sign in as one, go to the family Login page and enter their parent email (shown in the list) — the sign-in button appears on screen.</p>
          <div className="ilad-head-actions">
            <form action={loadSampleFamilies}><button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Load 6 sample families</button></form>
            <form action={clearAllStudents} className="ilad-clear">
              <input name="confirm" className="ilm-input" placeholder="Type CLEAR" aria-label="Type CLEAR to remove every student" />
              <button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Remove all students</button>
            </form>
          </div>
        </div>
      )}

      <details className="ilpo-card ilad-add" open={rows.length === 0}>
        <summary><h2>Add a student</h2></summary>
        <form action={createEnrollment} className="ilpo-form">
          <fieldset className="ilpo-radios">
            <legend className="ilpo-sr">Status</legend>
            <label><input type="radio" name="status" value="applicant" defaultChecked /> <span><strong>Applicant</strong>: track their paperwork; they can&apos;t sign in yet</span></label>
            <label><input type="radio" name="status" value="accepted" /> <span><strong>Accepted</strong>: the family can sign in now</span></label>
          </fieldset>
          <div className="ilpo-form-grid">
            <label>Student first name<input name="firstName" className="ilm-input" required /></label>
            <label>Student last name<input name="lastName" className="ilm-input" required /></label>
            <label>Program
              <select name="p_program" className="ilm-input" defaultValue="ILE">
                <option>ILE</option><option>ILE/Junior Counselor</option><option>GI</option><option>IW</option>
              </select>
            </label>
            <label>Grade<input name="p_grade" className="ilm-input" inputMode="numeric" /></label>
            <label>Student email (optional)<input name="studentEmail" type="email" className="ilm-input" /></label>
            <label>Program price ($)<input name="price" className="ilm-input" defaultValue="6550" inputMode="decimal" /></label>
            <label>Mother / guardian 1 name<input name="g1Name" className="ilm-input" /><input type="hidden" name="g1Relation" value="Mother" /></label>
            <label>Mother / guardian 1 email<input name="g1Email" type="email" className="ilm-input" required /></label>
            <label>Father / guardian 2 name<input name="g2Name" className="ilm-input" /><input type="hidden" name="g2Relation" value="Father" /></label>
            <label>Father / guardian 2 email<input name="g2Email" type="email" className="ilm-input" /></label>
          </div>
          <label className="ilpo-consent"><input type="checkbox" name="sendWelcome" defaultChecked /> <span>If accepted: email the family their acceptance &amp; welcome pack now</span></label>
          <p className="ilpo-small">Add the rest of the profile (address, phones, shirt size, school…) on the next screen, or <Link href="/staff/import/">import your spreadsheet</Link>. The payment schedule ($600 deposit, $1,000 by April 1, balance by June 1) and checklist fill in automatically. Early-bird price is $6,050.</p>
          <button type="submit" className="ile-btn ile-btn--primary">Add student</button>
        </form>
      </details>
    </section>
  )
}
