import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/portal/session'
import { recentAudit } from '@/lib/portal/audit'
import AdminNav from '../AdminNav'

export const metadata: Metadata = { title: 'Access log' }

export default async function ActivityPage() {
  const email = await requireAdmin()
  const rows = await recentAudit(300)
  return (
    <section className="ilpo-wrap">
      <AdminNav active="activity" email={email} />
      <header className="ilad-head">
        <div><h1 className="ilpo-h1">Access log</h1><p className="ilpo-muted">Who opened student records and documents, uploaded files or downloaded data — the most recent 300 entries.</p></div>
      </header>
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
