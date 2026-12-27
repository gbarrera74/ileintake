import type { Metadata } from 'next'
import Link from 'next/link'
import { read, money, isoToday, daysUntil, scheduleStatus } from '@/lib/portal/store'
import { requireStaff, isOwner } from '@/lib/portal/session'
import { sendTestPaymentEmail } from '@/lib/portal/actions'
import { paymentNoticeTo } from '@/lib/portal/paymentNotice'
import { parts } from '@/lib/program'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Payments' }

const fmt = (iso: string) => { const p = parts(iso); return `${p.month.slice(0, 3)} ${p.day}, ${p.year}` }
const METHOD: Record<string, string> = { check: 'Check', card: 'Card (Online)', transfer: 'Bank Transfer', scholarship: 'Scholarship', other: 'Other' }

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<{ sent?: string; err?: string }> }) {
  const email = await requireStaff()
  const data = await read()
  const { sent, err } = await searchParams
  const owner = isOwner(data, email)
  const today = isoToday()

  const ledger = data.enrollments
    .flatMap((e) => e.payments.map((p) => ({ ...p, e })))
    .sort((a, b) => b.date.localeCompare(a.date))
  const byMethod = ledger.reduce<Record<string, number>>((m, p) => ({ ...m, [p.method]: (m[p.method] ?? 0) + p.amount }), {})
  const byMonth = ledger.reduce<Record<string, number>>((m, p) => ({ ...m, [p.date.slice(0, 7)]: (m[p.date.slice(0, 7)] ?? 0) + p.amount }), {})
  const fees = ledger.reduce((a, p) => a + (p.fee ?? 0), 0)
  const months = Object.keys(byMonth).sort().slice(-12)
  const maxMonth = Math.max(1, ...months.map((k) => byMonth[k]))

  const upcoming = data.enrollments
    .flatMap((e) => scheduleStatus(e, today).filter((s) => s.remaining > 0).map((s) => ({ ...s, e })))
    .sort((a, b) => a.due.localeCompare(b.due))

  return (
    <section className="ilpo-wrap">
      <StaffNav active="payments" email={email} />
      <header className="ilad-head">
        <div><h1 className="ilpo-h1">Payments</h1><p className="ilpo-muted">Every payment recorded, and every installment still to come.</p></div>
        <div className="ilad-head-actions">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download; Link would prefetch it */}
          <a href="/staff/export/payments/" className="ile-btn ile-btn--ghost ile-btn--sm">Download Payments (CSV)</a>
          <Link href="/staff/reminders/" className="ile-btn ile-btn--ghost ile-btn--sm">Payment Reminders</Link>
          {owner && <form action={sendTestPaymentEmail}><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Send Test Payment E-mail</button></form>}
        </div>
      </header>
      {owner && <p className="ilpo-small" style={{ marginTop: -8 }}>Every payment recorded e-mails {paymentNoticeTo().join(', ')}.</p>}
      {sent && <p className="ilpo-success" role="status">Test payment e-mail sent to {sent}. Nothing was recorded.</p>}
      {err && <p className="ilm-form-error" role="alert">{err}</p>}

      {data.enrollments.some((e) => (e.checkNotices ?? []).some((c) => !c.receivedAt)) && (
        <article className="ilpo-card" style={{ marginBottom: 22 }}>
          <h2>Checks on the Way</h2>
          <table className="ilpo-table ilpo-table--tight">
            <thead><tr><th>Mailed</th><th>Student</th><th>Amount</th><th>Check #</th><th></th></tr></thead>
            <tbody>
              {data.enrollments.flatMap((e) => (e.checkNotices ?? []).filter((c) => !c.receivedAt).map((c) => ({ e, c }))).sort((a, b) => a.c.mailedOn.localeCompare(b.c.mailedOn)).map(({ e, c }) => (
                <tr key={c.id}><td>{c.mailedOn}</td><td>{e.student.firstName} {e.student.lastName}</td><td>{money(c.amount)}</td><td>{c.checkNumber ?? '-'}</td><td><Link href={`/staff/students/${e.id}/#checks`}>Record when it arrives</Link></td></tr>
              ))}
            </tbody>
          </table>
        </article>
      )}

      <div className="ilpo-grid">
        <article className="ilpo-card">
          <h2>By Method</h2>
          <ul className="ilad-split">
            {Object.entries(byMethod).sort((a, b) => b[1] - a[1]).map(([k, v]) => <li key={k}><span>{METHOD[k] ?? k}</span><strong>{money(v)}</strong></li>)}
            {!ledger.length && <li><span className="ilpo-muted">No payments yet.</span></li>}
          </ul>
          {fees > 0 && <p className="ilpo-small">Plus {money(fees)} in 3% card fees (Not counted toward balances).</p>}
        </article>
        <article className="ilpo-card">
          <h2>By Month</h2>
          {months.length ? (
            <ul className="ilad-bars">
              {months.map((k) => {
                const [y, m] = k.split('-')
                return <li key={k}><span>{parts(`${y}-${m}-01`).month.slice(0, 3)} {y.slice(2)}</span><div><i style={{ width: `${(byMonth[k] / maxMonth) * 100}%` }} /></div><strong>{money(byMonth[k])}</strong></li>
              })}
            </ul>
          ) : <p className="ilpo-muted">No payments yet.</p>}
        </article>
      </div>

      <article className="ilpo-card">
        <h2>Still to Come <span className="ilpo-count-small">{upcoming.length}</span></h2>
        {upcoming.length ? (
          <div className="ilad-table-wrap">
            <table className="ilpo-table">
              <thead><tr><th>Due</th><th>Student</th><th>Installment</th><th>Amount left</th><th>Status</th></tr></thead>
              <tbody>
                {upcoming.map((u) => {
                  const d = daysUntil(u.due, today)
                  return (
                    <tr key={u.e.id + u.label}>
                      <td>{fmt(u.due)}<span className="ilad-sub">{d < 0 ? `${-d} days late` : d === 0 ? 'Today' : `in ${d} days`}</span></td>
                      <td><Link href={`/staff/students/${u.e.id}/`} className="ilad-name">{u.e.student.lastName}, {u.e.student.firstName}</Link></td>
                      <td>{u.label}</td>
                      <td className="ilad-num">{money(u.remaining)}</td>
                      <td><em className={`ilpo-chip ilpo-chip--${u.state}`}>{u.state === 'overdue' ? 'Past due' : u.state === 'partial' ? 'Part paid' : 'Upcoming'}</em></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="ilpo-muted">Nothing outstanding.</p>}
      </article>

      <article className="ilpo-card">
        <h2>Payments Received <span className="ilpo-count-small">{ledger.length}</span></h2>
        {ledger.length ? (
          <div className="ilad-table-wrap">
            <table className="ilpo-table">
              <thead><tr><th>Date</th><th>Student</th><th>Method</th><th>Note</th><th>Amount</th></tr></thead>
              <tbody>
                {ledger.map((p) => (
                  <tr key={p.id}>
                    <td>{fmt(p.date)}</td>
                    <td><Link href={`/staff/students/${p.e.id}/`} className="ilad-name">{p.e.student.lastName}, {p.e.student.firstName}</Link></td>
                    <td>{METHOD[p.method] ?? p.method}</td>
                    <td>{p.note ?? ''}</td>
                    <td className="ilad-num">{money(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ilpo-muted">No payments recorded yet.</p>}
      </article>
    </section>
  )
}
