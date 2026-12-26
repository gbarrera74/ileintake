import type { Metadata } from 'next'
import Link from 'next/link'
import { read, money, isoToday, scheduleStatus, daysUntil, isActive } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { reminderSettings, dueReminders, buildReminder } from '@/lib/portal/reminders'
import { runRemindersNow } from '@/lib/portal/actions'
import { testMode } from '@/lib/portal/testmode'
import { parts } from '@/lib/program'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Payment reminders' }

const short = (iso: string) => { const p = parts(iso); return `${p.weekday.slice(0, 3)}, ${p.month.slice(0, 3)} ${p.day}` }
const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)

export default async function Reminders({ searchParams }: { searchParams: Promise<{ ran?: string; failed?: string; off?: string }> }) {
  const email = await requireStaff()
  const { ran, failed, off } = await searchParams
  const data = await read()
  const trip = data.trips[0]
  const set = reminderSettings(trip)
  const today = isoToday()
  const dueToday = dueReminders(data.enrollments, trip, today)

  // What's coming up over the next 30 days: each reminder and the day it will go out.
  const upcoming = data.enrollments.filter((e) => isActive(e)).flatMap((e) =>
    scheduleStatus(e, today).filter((s) => s.remaining > 0 && s.due >= today).flatMap((s) =>
      set.daysBefore.map((d) => ({ e, s, d, on: addDays(s.due, -d) }))
        .filter((x) => x.on >= today && daysUntil(x.on, today) <= 30 && !e.remindersSent?.[`${s.due}|${s.label}|${x.d}`]),
    ),
  ).sort((a, b) => a.on.localeCompare(b.on))

  const sent = data.enrollments.flatMap((e) => Object.entries(e.remindersSent ?? {}).map(([k, at]) => {
    const [due, label, kind] = k.split('|')
    return { e, due, label, at, manual: kind.startsWith('manual') }
  })).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50)

  // Preview: the next reminder due, or else any family's next unpaid payment.
  const fallback = data.enrollments.filter((e) => isActive(e)).map((e) => ({ e, s: scheduleStatus(e, today).find((x) => x.remaining > 0 && x.due >= today) })).find((x) => x.s)
  const sample = upcoming[0] ?? (fallback?.s ? { e: fallback.e, s: fallback.s, d: Math.min(...set.daysBefore) } : null)
  const preview = sample ? buildReminder({ e: sample.e, label: sample.s.label, due: sample.s.due, remaining: sample.s.remaining, days: sample.d }, trip, sample.e.guardians[0] ?? { name: '', email: '' }, '#') : null

  return (
    <section className="ilpo-wrap">
      <StaffNav active="payments" email={email} />
      <header className="ilad-head">
        <div>
          <h1 className="ilpo-h1">Payment Reminders</h1>
          <p className="ilpo-muted">
            {set.enabled
              ? <>Parents get an e-mail {set.daysBefore.map((d) => d === 0 ? 'on the due date' : d === 1 ? 'the day before' : `${d} days before`).join(' and ')} each payment is due, unless it&apos;s already paid. Students never get them.</>
              : <>Automatic reminders are <strong>off</strong>.</>}{' '}
            <Link href="/staff/trip/#reminders">Change</Link>
          </p>
        </div>
        <div className="ilad-head-actions">
          <form action={runRemindersNow}><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm" disabled={!set.enabled || !dueToday.length}>Send today&apos;s reminders now ({dueToday.length})</button></form>
        </div>
      </header>
      {ran !== undefined && <div className={failed && failed !== '0' ? 'ilpo-alert' : 'ilpo-success'} role="status">{off ? 'Reminders are turned off.' : `${ran} reminder${ran === '1' ? '' : 's'} ${testMode() ? 'recorded (Test site: Not e-mailed)' : 'sent'}.${failed && failed !== '0' ? ` ${failed} could not be sent; they'll be tried again next time.` : ''}`}</div>}
      {testMode() && <p className="ilpo-small">Test site: Reminders are recorded here but never e-mailed.</p>}

      <div className="ilpo-grid ilpo-grid--2">
        <article className="ilpo-card">
          <h2>Coming Up (Next 30 Days)</h2>
          {upcoming.length ? (
            <table className="ilpo-table ilpo-table--tight">
              <thead><tr><th>Goes out</th><th>Student</th><th>Payment</th><th>Due</th></tr></thead>
              <tbody>
                {upcoming.map((x) => (
                  <tr key={`${x.e.id}${x.s.label}${x.d}`}>
                    <td>{x.on === today ? 'Today' : short(x.on)}<span className="ilad-sub">{x.d === 1 ? 'day before' : x.d === 0 ? 'due date' : `${x.d} days before`}</span></td>
                    <td><Link href={`/staff/students/${x.e.id}/#reminders`}>{x.e.student.firstName} {x.e.student.lastName}</Link></td>
                    <td>{money(x.s.remaining)}<span className="ilad-sub">{x.s.label}</span></td>
                    <td>{short(x.s.due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="ilpo-muted">{set.enabled ? 'No reminders due in the next 30 days.' : 'Reminders are off.'}</p>}
          {data.enrollments.some((e) => e.remindersPaused && isActive(e)) && <p className="ilpo-small">Paused for: {data.enrollments.filter((e) => e.remindersPaused && isActive(e)).map((e) => `${e.student.firstName} ${e.student.lastName}`).join(', ')}</p>}
        </article>

        <article className="ilpo-card">
          <h2>Recently Sent</h2>
          {sent.length ? (
            <table className="ilpo-table ilpo-table--tight">
              <tbody>
                {sent.map((x) => (
                  <tr key={`${x.e.id}${x.at}`}>
                    <td>{x.at.slice(0, 10)}</td>
                    <td><Link href={`/staff/students/${x.e.id}/`}>{x.e.student.firstName} {x.e.student.lastName}</Link></td>
                    <td>{x.label}<span className="ilad-sub">due {x.due}{x.manual ? ' · sent by Staff' : ''}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p className="ilpo-muted">None yet.</p>}
        </article>
      </div>

      {preview && (
        <div className="ilpo-card">
          <h2>What Parents Receive</h2>
          <p className="ilpo-small" style={{ marginTop: 0 }}><strong>Subject:</strong> {preview.subject}</p>
          <iframe title="Reminder e-mail" srcDoc={preview.html} className="ilpo-email-frame" style={{ height: 720 }} sandbox="" />
        </div>
      )}
    </section>
  )
}
