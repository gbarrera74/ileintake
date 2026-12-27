import type { Metadata } from 'next'
import Link from 'next/link'
import { read, isoToday, daysUntil } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { describeTrigger, sendDate, inAudience, dueToday, AUDIENCES } from '@/lib/portal/campaigns'
import { toggleCampaign, addStarterCampaigns, runScheduledNow } from '@/lib/portal/actions'
import { testMode } from '@/lib/portal/testmode'
import { parts } from '@/lib/program'
import StaffNav from '../StaffNav'
import type { Campaign } from '@/lib/portal/types'

export const metadata: Metadata = { title: 'Scheduled E-mails' }

const short = (iso: string) => { const p = parts(iso); return `${p.weekday.slice(0, 3)}, ${p.month.slice(0, 3)} ${p.day}, ${p.year}` }

export default async function Emails({ searchParams }: { searchParams: Promise<{ ran?: string; failed?: string; starters?: string }> }) {
  const email = await requireStaff()
  const q = await searchParams
  const data = await read()
  const trip = data.trips[0]
  const today = isoToday()
  const list = data.campaigns ?? []
  const audienceLabel = (c: Campaign) => AUDIENCES.find((a) => a.value === c.audience)?.label ?? c.audience
  const next = (c: Campaign) => {
    if (c.trigger.type === 'afterAcceptance') return 'For each family as they’re accepted'
    const d = sendDate(c, trip)!
    return d < today ? `Was ${short(d)}` : d === today ? 'Today' : `${short(d)} (In ${daysUntil(d, today)} days)`
  }
  const order = (c: Campaign) => (c.trigger.type === 'afterAcceptance' ? '0000' : sendDate(c, trip) ?? '9999')
  const upcoming = list.filter((c) => c.enabled).sort((a, b) => order(a).localeCompare(order(b)))
  const off = list.filter((c) => !c.enabled).sort((a, b) => order(a).localeCompare(order(b)))
  const dueNow = list.filter((c) => c.enabled).reduce((n, c) => n + dueToday(c, data, today).length, 0)

  const table = (rows: Campaign[]) => (
    <div className="ilad-table-wrap">
      <table className="ilpo-table ilad-table">
        <thead><tr><th>E-mail</th><th>When</th><th>Who</th><th>Sent</th><th><span className="ilpo-sr">On/off</span></th></tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              <td><Link href={`/staff/emails/${c.id}/`} className="ilad-name">{c.name}</Link><span className="ilad-sub">{c.subject}</span></td>
              <td>{describeTrigger(c.trigger)}<span className="ilad-sub">{next(c)}</span></td>
              <td><span className="ilad-sub">{audienceLabel(c)}{c.includeStudents ? ' + students' : ''}</span><span className="ilad-sub">{data.enrollments.filter((e) => inAudience(c, e, trip)).length} families today</span></td>
              <td>{Object.keys(c.sent).length}</td>
              <td>
                <form action={toggleCampaign}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value="/staff/emails/" />
                  <button type="submit" className={`ilpo-toggle${c.enabled ? ' is-on' : ''}`} aria-pressed={c.enabled} title={c.enabled ? 'On: Click to switch off' : 'Off: Click to switch on'}><span />{c.enabled ? 'On' : 'Off'}</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  return (
    <section className="ilpo-wrap">
      <StaffNav active="emails" email={email} />
      <header className="ilad-head">
        <div>
          <h1 className="ilpo-h1">Scheduled E-mails</h1>
          <p className="ilpo-muted">E-mails that go to accepted families automatically on the right day: Deadlines, check-ins, and countdowns. Each family gets each e-mail once, with their own sign-in button. Payment reminders are set up separately under <Link href="/staff/reminders/">Payments → Payment Reminders</Link>.</p>
        </div>
        <div className="ilad-head-actions">
          <Link href="/staff/emails/new/" className="ile-btn ile-btn--primary ile-btn--sm">New Scheduled E-mail</Link>
          <form action={runScheduledNow}><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm" disabled={!dueNow}>Send Today&apos;s E-mails Now ({dueNow})</button></form>
        </div>
      </header>
      {q.ran !== undefined && <div className="ilpo-success" role="status">{q.ran} e-mail{q.ran === '1' ? '' : 's'} {testMode() ? 'recorded (Test site: Not e-mailed)' : 'sent'}.{q.failed && q.failed !== '0' ? ` ${q.failed} failed and will be retried.` : ''}</div>}
      {q.starters && <div className="ilpo-success" role="status">Starter e-mails added. They&apos;re switched off: Open each one, check the wording and dates, then switch it on.</div>}
      {testMode() && <p className="ilpo-small">Test site: E-mails are recorded but never sent.</p>}

      {!list.length && (
        <div className="ilpo-card">
          <h2>Get Started</h2>
          <p className="ilpo-muted">Add a ready-made set for ILE&apos;s usual deadlines (Forms check-in, passport check, medical info, documents deadline, handbook, one week to go, and welcome home). They&apos;re added switched off so you can review the wording first.</p>
          <form action={addStarterCampaigns}><button type="submit" className="ile-btn ile-btn--primary">Add the Starter E-mails</button></form>
        </div>
      )}
      {upcoming.length > 0 && <div className="ilpo-card"><h2>On <span className="ilpo-count-small">{upcoming.length}</span></h2>{table(upcoming)}</div>}
      {off.length > 0 && <div className="ilpo-card"><h2>Off/Drafts <span className="ilpo-count-small">{off.length}</span></h2>{table(off)}</div>}
    </section>
  )
}
