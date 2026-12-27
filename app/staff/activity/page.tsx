import type { Metadata } from 'next'
import { requireStaff } from '@/lib/portal/session'
import { recentAudit, audit } from '@/lib/portal/audit'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Access Log' }

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const email = await requireStaff()
  const q = ((await searchParams).q ?? '').trim().toLowerCase().slice(0, 80)
  await audit(email, 'viewed the access log', undefined, q ? `search: ${q}` : undefined)
  const all = await recentAudit(3000)
  const rows = (q ? all.filter((r) => [r.email, r.action, r.target, r.detail].some((v) => v?.toLowerCase().includes(q))) : all).slice(0, 500)
  return (
    <section className="ilpo-wrap">
      <StaffNav active="activity" email={email} />
      <header className="ilad-head">
        <div><h1 className="ilpo-h1">Access Log</h1><p className="ilpo-muted">Sign-ins and failed attempts, who opened student records, medical details, and documents, uploads, downloads, payments, and changes. Showing the most recent {rows.length}{q ? ' matching' : ''} entries.</p></div>
      </header>
      <form method="get" className="ilpo-form" style={{ marginBottom: 16, display: 'flex', gap: 8 }}>
        <input name="q" defaultValue={q} className="ilm-input" placeholder="Search by person, action, or student (E.g. failed, passport, Maeve)" aria-label="Search the access log" />
        <button type="submit" className="ile-btn ile-btn--ghost">Search</button>
      </form>
      <article className="ilpo-card">
        {rows.length ? (
          <div className="ilad-table-wrap">
            <table className="ilpo-table">
              <thead><tr><th>When</th><th>Who</th><th>What</th><th>Student</th><th>Detail</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="ilad-num">{r.ts.slice(0, 16).replace('T', ' ')} UTC</td>
                    <td>{r.email}</td>
                    <td>{r.action}</td>
                    <td>{r.target ?? ''}</td>
                    <td>{r.detail ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ilpo-muted">Nothing logged yet.</p>}
      </article>
    </section>
  )
}
