import type { Metadata } from 'next'
import Link from 'next/link'
import { read, money, paidTotal } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { confirmImport, cancelImport } from '@/lib/portal/actions'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Import spreadsheet' }

const STATUS: Record<string, string> = { applicant: 'Applicant', accepted: 'Accepted', withdrawn: 'Withdrawn', declined: 'Not accepted' }

export default async function ImportPage({ searchParams }: { searchParams: Promise<{ err?: string; done?: string; dons?: string }> }) {
  const email = await requireStaff()
  const { err, done, dons } = await searchParams
  const data = await read()
  const p = data.pendingImport

  return (
    <section className="ilpo-wrap">
      <StaffNav active="import" email={email} />
      <h1 className="ilpo-h1">Import From Spreadsheet</h1>
      <p className="ilpo-muted">Upload the applicant spreadsheet (Like <em>ILE Applicants 2026</em>) to add everyone at once instead of typing them in. Columns are matched by their heading, so the order doesn&apos;t matter.</p>
      {err && <div className="ilpo-alert" role="alert">{err}</div>}
      {done && <div className="ilpo-success" role="status">Imported {done} {done === '1' ? 'student' : 'students'}{dons && dons !== '0' ? ` and ${dons} donations` : ''}. <Link href="/staff/">See the Students</Link>.</div>}

      {p ? (
        <>
          <div className="ilpo-card">
            <h2>Check Before Importing: {p.fileName}</h2>
            <p className="ilpo-small" style={{ marginTop: 0 }}>Nothing has been saved yet. No e-mails are sent by importing; send welcome e-mails from each student&apos;s page when you&apos;re ready.</p>
            <div className="ilad-stats ilad-stats--3">
              <div><span>Students</span><strong>{p.enrollments.length}</strong><em>{['applicant', 'accepted', 'withdrawn'].map((s) => { const n = p.enrollments.filter((e) => e.status === s).length; return n ? `${n} ${STATUS[s].toLowerCase()}` : '' }).filter(Boolean).join(' · ')}.</em></div>
              <div><span>Payments Found</span><strong>{money(p.enrollments.reduce((a, e) => a + paidTotal(e), 0))}</strong><em>Recorded as &ldquo;imported.&rdquo;</em></div>
              <div><span>Donations</span><strong>{p.donations.length}</strong><em>{money(p.donations.reduce((a, d) => a + d.amount, 0))}.</em></div>
            </div>
            {p.skipped.length > 0 && <div className="ilpo-alert"><strong>Skipped:</strong> {p.skipped.join(', ')}</div>}
            <div className="ilad-head-actions" style={{ marginTop: 16 }}>
              <form action={confirmImport}><input type="hidden" name="id" value={p.id} /><button type="submit" className="ile-btn ile-btn--primary">Import {p.enrollments.length} Students{p.donations.length ? ` and ${p.donations.length} Donations` : ''}</button></form>
              <form action={cancelImport}><button type="submit" className="ile-btn ile-btn--ghost">Cancel</button></form>
            </div>
          </div>

          {p.enrollments.length > 0 && (
            <div className="ilpo-card">
              <h2>Students</h2>
              <div className="ilad-table-wrap">
                <table className="ilpo-table ilad-table">
                  <thead><tr><th>Student</th><th>Status</th><th>Parents</th><th>Checklist</th><th>Paid</th><th>Notes for Staff</th></tr></thead>
                  <tbody>
                    {p.enrollments.map((e) => (
                      <tr key={e.id}>
                        <td><strong>{e.student.lastName}, {e.student.firstName}</strong><span className="ilad-sub">{[e.profile?.program, e.profile?.grade && `Grade ${e.profile.grade}`, e.profile?.state].filter(Boolean).join(' · ')}</span></td>
                        <td>{STATUS[e.status ?? 'accepted']}</td>
                        <td><span className="ilad-sub">{e.guardians.map((g) => `${g.name}${g.email ? ` · ${g.email}` : ''}`).join(', ') || '-'}</span></td>
                        <td>{e.checklist.filter((c) => c.done).length}/{e.checklist.length}</td>
                        <td>{money(paidTotal(e))}</td>
                        <td><span className="ilad-sub ilpo-pre">{e.staffNotes ?? ''}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {p.donations.length > 0 && (
            <div className="ilpo-card">
              <h2>Donations</h2>
              <table className="ilpo-table ilpo-table--tight">
                <tbody>
                  {p.donations.map((d) => <tr key={d.id}><td><strong>{d.organization || [d.firstName, d.lastName].filter(Boolean).join(' ')}</strong>{d.organization && (d.firstName || d.lastName) ? <span className="ilad-sub">{[d.firstName, d.lastName].filter(Boolean).join(' ')}</span> : null}</td><td>{money(d.amount)}</td></tr>)}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <form action="/staff/import/upload/" method="post" encType="multipart/form-data" className="ilpo-card ilpo-form">
          <h2>Upload</h2>
          <div className="ilpo-form-grid">
            <label className="ilpo-span2">Spreadsheet (.xlsx or .csv)<input name="file" type="file" required accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" /></label>
            <label>Import students as
              <select name="status" className="ilm-input" defaultValue="applicant">
                <option value="applicant">Applicants (can&apos;t sign in yet)</option>
                <option value="accepted">Accepted (Can sign in; no e-mail sent)</option>
              </select>
            </label>
            <label>Program price ($)<input name="price" className="ilm-input" defaultValue="6550" inputMode="decimal" /></label>
          </div>
          <ul className="ilpo-small ilpo-bullets">
            <li><strong>Applicants tab:</strong> Each row becomes a student, with any payments, checklist ticks (Dates kept), parents, and their profile.</li>
            <li><strong>Canceled tab:</strong> Imported as withdrawn.</li>
            <li><strong>Donations tab:</strong> Added to Donations.</li>
            <li>Students already in the dashboard (Same name) are skipped, so it&apos;s safe to upload again.</li>
            <li>You&apos;ll see everything before it&apos;s saved.</li>
          </ul>
          <button type="submit" className="ile-btn ile-btn--primary">Upload and Check</button>
        </form>
      )}
    </section>
  )
}
