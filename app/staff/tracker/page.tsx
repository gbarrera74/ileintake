import type { Metadata } from 'next'
import Link from 'next/link'
import { read, money, isoToday, scheduleStatus, checksOnTheWay } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { studentRow } from '@/lib/portal/overview'
import { onlineDone, medicalComplete } from '@/lib/portal/online'
import { parts } from '@/lib/program'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Tracker' }

// One row per student, like the office's Google Sheet: every payment and every
// form or document, and a plain list of what's still needed.

const short = (iso: string) => { const p = parts(iso); return `${p.month.slice(0, 3)} ${p.day}` }
const METHOD: Record<string, string> = { check: 'check', card: 'online', transfer: 'bank', scholarship: 'scholarship', other: 'other' }

const COLS = [
  { key: 'deposit', label: '$600 deposit', match: /^deposit/i },
  { key: 'second', label: '$1,000 by Apr 1', match: /second/i },
  { key: 'final', label: 'Balance by Jun 1', match: /final|balance/i },
]

type Cell = { ok: boolean; text: string; optional?: boolean }
const Yes = ({ c }: { c: Cell }) => (
  <td className={`iltr-cell ${c.ok ? 'is-ok' : c.optional ? 'is-opt' : 'is-need'}`}>{c.ok ? '✓ ' : ''}{c.text}</td>
)

const VIEWS = [
  { key: 'accepted', label: 'All accepted' },
  { key: 'owing', label: 'Owes money' },
  { key: 'pastdue', label: 'Past due' },
  { key: 'forms', label: 'Missing forms or documents' },
  { key: 'done', label: 'Everything done' },
  { key: 'applicants', label: 'Applicants' },
] as const
type View = (typeof VIEWS)[number]['key']

export default async function TrackerPage({ searchParams }: { searchParams: Promise<{ v?: string; q?: string }> }) {
  const email = await requireStaff()
  const { v = 'accepted', q = '' } = await searchParams
  const view = (VIEWS.some((x) => x.key === v) ? v : 'accepted') as View
  const data = await read()
  const trip = data.trips[0]
  const today = isoToday()

  const rows = data.enrollments
    .map((e) => {
      const t = data.trips.find((x) => x.id === e.tripId) ?? trip
      const r = studentRow(e, t, today)
      const sched = scheduleStatus(e, today)
      const has = (kind: string) => (e.uploads ?? []).some((u) => u.kind === kind)
      const check = (key: string) => e.checklist.find((c) => c.key === key)
      const dateOf = (iso?: string) => (iso ? short(iso.slice(0, 10)) : 'Done')
      const forms = {
        release: { ok: onlineDone(e, 'release'), text: onlineDone(e, 'release') ? dateOf(e.online?.release?.submittedAt) : 'Needed' },
        flight: { ok: onlineDone(e, 'flight'), text: onlineDone(e, 'flight') ? dateOf(e.online?.flight?.submittedAt) : 'Needed' },
        passport: { ok: onlineDone(e, 'passport'), text: onlineDone(e, 'passport') ? dateOf(e.online?.passport?.submittedAt) : 'Needed' },
        medical: { ok: medicalComplete(e), text: medicalComplete(e) ? dateOf(e.medical?.updatedAt) : 'Needed' },
        credit: { ok: onlineDone(e, 'credit'), text: onlineDone(e, 'credit') ? dateOf(e.online?.credit?.submittedAt) : 'Optional', optional: true },
        passportScan: { ok: has('passport'), text: has('passport') ? 'In' : 'Needed' },
        photo: { ok: has('photo'), text: has('photo') ? 'In' : 'Needed' },
        releaseMailed: { ok: Boolean(check('agreement')?.done), text: check('agreement')?.done ? dateOf(check('agreement')?.doneAt) : 'Needed' },
        insurance: { ok: has('insurance'), text: has('insurance') ? 'In' : 'Needed' },
        eta: { ok: has('eta'), text: has('eta') ? 'In' : 'Needed' },
        medDeposit: { ok: Boolean(check('medicalDeposit')?.done), text: check('medicalDeposit')?.done ? dateOf(check('medicalDeposit')?.doneAt) : 'Needed' },
      } satisfies Record<string, Cell>
      const extraForms = t.forms.filter((f) => f.required).map((f) => ({ title: f.title, done: r.docs.find((d) => d.label === f.title)?.done ?? false }))
      const needed = [
        ...sched.filter((s) => s.state === 'overdue').map((s) => `${money(s.remaining)} past due (${shortLabel(s.label)})`),
        ...(forms.release.ok ? [] : ['Release']),
        ...(forms.flight.ok ? [] : ['Flight info']),
        ...(forms.passport.ok ? [] : ['Passport info']),
        ...(forms.medical.ok ? [] : ['Medical form']),
        ...(forms.passportScan.ok ? [] : ['Passport scan']),
        ...(forms.photo.ok ? [] : ['Headshot']),
        ...(forms.releaseMailed.ok ? [] : ['Notarized release (mail)']),
        ...(forms.insurance.ok ? [] : ['Insurance card']),
        ...(forms.eta.ok ? [] : ['UK ETA']),
        ...(forms.medDeposit.ok ? [] : ['$100 medical deposit']),
        ...extraForms.filter((f) => !f.done).map((f) => f.title),
      ]
      const papersMissing = needed.filter((n) => !n.includes('past due')).length
      return { r, e, sched, forms, needed, papersMissing, checks: checksOnTheWay(e) }
    })
    .sort((a, b) => a.r.sortName.localeCompare(b.r.sortName))

  const needle = q.trim().toLowerCase()
  const inView = (x: (typeof rows)[number], k: View) => {
    if (k === 'applicants') return x.r.status === 'applicant'
    if (x.r.status !== 'accepted') return false
    switch (k) {
      case 'owing': return x.r.balance > 0
      case 'pastdue': return x.r.isOverdue
      case 'forms': return x.papersMissing > 0
      case 'done': return x.needed.length === 0 && x.r.balance === 0
      default: return true
    }
  }
  const shown = rows.filter((x) => inView(x, view) && (!needle || x.r.name.toLowerCase().includes(needle) || x.e.guardians.some((g) => `${g.name} ${g.email}`.toLowerCase().includes(needle))))
  const active = rows.filter((x) => x.r.active)
  const sum = (fn: (x: (typeof rows)[number]) => number) => active.reduce((s, x) => s + fn(x), 0)

  return (
    <section className="ilpo-wrap ilpo-wrap--wide">
      <StaffNav active="tracker" email={email} />
      <header className="ilad-head">
        <div>
          <h1 className="ilpo-h1">Tracker</h1>
          <p className="ilpo-muted">Every student on one page: what they&apos;ve paid, which forms are in, and what&apos;s still needed. It updates by itself as families pay and fill in forms.</p>
        </div>
        <div className="ilad-head-actions">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download; Link would prefetch it */}
          <a href="/staff/export/tracker/" className="ile-btn ile-btn--ghost ile-btn--sm">Download as a spreadsheet (CSV)</a>
        </div>
      </header>

      <div className="ilad-stats">
        <div><span>Students</span><strong>{active.length}</strong><em>accepted</em></div>
        <div><span>Collected</span><strong>{money(sum((x) => x.r.paid))}</strong><em>of {money(sum((x) => x.r.price))}</em></div>
        <div><span>Still owed</span><strong>{money(sum((x) => x.r.balance))}</strong><em>{active.filter((x) => x.r.balance > 0).length} families</em></div>
        <div className={active.some((x) => x.r.isOverdue) ? 'is-bad' : ''}><span>Past due</span><strong>{money(sum((x) => x.r.overdueAmount))}</strong><em>{active.filter((x) => x.r.isOverdue).length} families</em></div>
        <div><span>All paperwork in</span><strong>{active.filter((x) => x.papersMissing === 0).length}/{active.length}</strong><em>forms, uploads, medical deposit</em></div>
        <div><span>Completely done</span><strong>{active.filter((x) => x.needed.length === 0 && x.r.balance === 0).length}/{active.length}</strong><em>paid in full and all paperwork in</em></div>
      </div>

      <div className="ilpo-card">
        <form className="ilad-filters" action="/staff/tracker/" method="get">
          <div className="ilb-chips ilad-chips" role="group" aria-label="Show">
            {VIEWS.map((x) => (
              <Link key={x.key} href={`/staff/tracker/?v=${x.key}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={`ilb-chip${x.key === view ? ' is-active' : ''}`}>
                {x.label}<span className="ilb-chip-n">{rows.filter((r) => inView(r, x.key)).length}</span>
              </Link>
            ))}
          </div>
          <input type="hidden" name="v" value={view} />
          <label className="ilpo-sr" htmlFor="iltr-q">Search students or parents</label>
          <input id="iltr-q" name="q" type="search" className="ilm-input ilad-search" placeholder="Search name or parent" defaultValue={q} />
        </form>

        {shown.length ? (
          <div className="iltr-wrap">
            <table className="iltr">
              <thead>
                <tr className="iltr-groups">
                  <th rowSpan={2} className="iltr-sticky">Student</th>
                  <th colSpan={7} className="iltr-g-money">Payments</th>
                  <th colSpan={5} className="iltr-g-forms">Online forms</th>
                  <th colSpan={6} className="iltr-g-docs">Documents &amp; mail-ins</th>
                  <th rowSpan={2}>Still needed</th>
                </tr>
                <tr>
                  <th>Price</th><th>Paid</th><th>Balance</th>
                  {COLS.map((c) => <th key={c.key}>{c.label}</th>)}
                  <th>Payments made</th>
                  <th>Release</th><th>Flight</th><th>Passport info</th><th>Medical</th><th>HS credit</th>
                  <th>Passport scan</th><th>Headshot</th><th>Insurance card</th><th>UK ETA</th><th>Notarized release (mail)</th><th>$100 medical deposit (mail)</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ r, e, sched, forms, needed, checks }) => (
                  <tr key={e.id}>
                    <th scope="row" className="iltr-sticky iltr-name">
                      <Link href={`/staff/students/${e.id}/`}>{e.student.lastName}, {e.student.firstName}</Link>
                      <span>{e.guardians.map((g) => g.name || g.email).join(' & ') || 'No parent on file'}</span>
                      {r.status === 'applicant' && <em className="ilpo-chip ilpo-chip--due">Applicant</em>}
                    </th>
                    <td className="iltr-num">{money(r.price)}</td>
                    <td className="iltr-num">{money(r.paid)}</td>
                    <td className={`iltr-num ${r.balance === 0 ? 'is-ok' : ''}`}>{r.balance === 0 ? '✓ Paid' : money(r.balance)}</td>
                    {COLS.map((c, i) => {
                      const s = sched.find((x) => c.match.test(x.label)) ?? sched[i]
                      if (!s) return <td key={c.key} className="iltr-cell is-opt">—</td>
                      const cls = s.state === 'paid' ? 'is-ok' : s.state === 'overdue' ? 'is-late' : s.state === 'partial' ? 'is-part' : 'is-opt'
                      const text = s.state === 'paid' ? '✓ Paid' : s.state === 'overdue' ? `Past due ${money(s.remaining)}` : s.state === 'partial' ? `${money(s.remaining)} left · due ${short(s.due)}` : `Due ${short(s.due)}`
                      return <td key={c.key} className={`iltr-cell ${cls}`}>{text}</td>
                    })}
                    <td className="iltr-pays">
                      {e.payments.length ? e.payments.slice().sort((a, b) => a.date.localeCompare(b.date)).map((p) => (
                        <span key={p.id}>{short(p.date)}: {money(p.amount)} {METHOD[p.method] ?? p.method}</span>
                      )) : <span className="iltr-none">None yet</span>}
                      {checks.map((c) => <span key={c.id} className="iltr-coming">Check mailed {short(c.mailedOn)}: {money(c.amount)}</span>)}
                    </td>
                    <Yes c={forms.release} /><Yes c={forms.flight} /><Yes c={forms.passport} /><Yes c={forms.medical} /><Yes c={forms.credit} />
                    <Yes c={forms.passportScan} /><Yes c={forms.photo} /><Yes c={forms.insurance} /><Yes c={forms.eta} /><Yes c={forms.releaseMailed} /><Yes c={forms.medDeposit} />
                    <td className="iltr-needed">{needed.length ? needed.join(', ') : r.balance > 0 ? <span className="iltr-none">Only the remaining balance</span> : <strong className="iltr-done">All done</strong>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ilpo-muted">{rows.length ? 'No students match.' : 'No students yet.'}</p>}
        <p className="ilpo-small" style={{ marginTop: 14 }}>The notarized release and the $100 medical deposit are ticked on each student&apos;s page (Checklist) when the originals arrive. Forms and uploads tick themselves when the family sends them.</p>
      </div>
    </section>
  )
}

function shortLabel(label: string) {
  return COLS.find((c) => c.match.test(label))?.label ?? label
}

