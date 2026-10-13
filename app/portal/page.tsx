import type { Metadata } from 'next'
import Link from 'next/link'
import { read, emailsFor, isGuardian, paidTotal, balance, scheduleStatus, daysUntil, isoToday, money } from '@/lib/portal/store'
import { requireEmail, isAdmin } from '@/lib/portal/session'
import { stripeEnabled, recordCheckoutSession } from '@/lib/portal/stripe'
import { signOut, payOnline } from '@/lib/portal/actions'
import { parts } from '@/lib/program'

export const metadata: Metadata = { title: 'Your Trip' }

const fmt = (iso: string) => { const p = parts(iso); return `${p.month} ${p.day}, ${p.year}` }
const fmtShort = (iso: string) => { const p = parts(iso); return `${p.weekday.slice(0, 3)}, ${p.month.slice(0, 3)} ${p.day}` }
const STATE_LABEL = { paid: 'Paid', partial: 'Part paid', due: 'Upcoming', overdue: 'Past due' } as const

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ s?: string; paid?: string }> }) {
  const email = await requireEmail()
  const admin = isAdmin(email)
  const { s, paid } = await searchParams

  let justPaid = false
  if (paid && stripeEnabled()) {
    try { await recordCheckoutSession(paid) } catch { /* the webhook will still record it */ }
    justPaid = true
  }

  const data = await read()
  const mine = data.enrollments.filter((e) => admin || emailsFor(e).includes(email))
  const enrollment = mine.find((e) => e.id === s) ?? (admin ? undefined : mine[0]) // staff pick a student from the admin list

  if (!enrollment) {
    return (
      <section className="ilpo-wrap">
        <Topbar email={email} admin={admin} />
        <div className="ilpo-card ilpo-empty">
          <h1>Welcome!</h1>
          {admin ? (
            <p>You&apos;re signed in as staff. Open the <Link href="/portal/admin/">admin area</Link> to add students, then choose one to preview their dashboard.</p>
          ) : (
            <p>We couldn&apos;t find an enrollment for <strong>{email}</strong> yet. If you&apos;ve just been accepted, the ILE team will connect your account shortly — or call 855-IRISH-LIFE.</p>
          )}
        </div>
      </section>
    )
  }

  const trip = data.trips.find((t) => t.id === enrollment.tripId) ?? data.trips[0]
  const today = isoToday()
  const toGo = daysUntil(trip.departs, today)
  const showMoney = admin || isGuardian(enrollment, email)
  const sched = scheduleStatus(enrollment, today)
  const paidCents = paidTotal(enrollment)
  const due = balance(enrollment)
  const pct = enrollment.price ? Math.min(100, Math.round((paidCents / enrollment.price) * 100)) : 0
  const nextDue = sched.find((x) => x.remaining > 0)
  const doneCount = enrollment.checklist.filter((c) => c.done).length
  const upcomingDates = trip.importantDates.filter((d) => d.date >= today).slice(0, 5)
  const name = enrollment.student.firstName
  const uploads = enrollment.uploads ?? []
  const photo = uploads.filter((u) => u.kind === 'photo').at(-1)
  const has = (kind: string, formId?: string) => uploads.some((u) => u.kind === kind && (!formId || u.formId === formId))
  const docItems = [
    ...trip.forms.filter((f) => f.required).map((f) => ({ label: f.title, done: has('form', f.id) })),
    { label: 'Passport photo page', done: has('passport') },
    { label: `Photo of ${name}`, done: has('photo') },
    { label: 'Health insurance proof', done: has('insurance') },
    { label: 'Medical & emergency information', done: Boolean(enrollment.medical?.consentTreatment) },
  ]
  const docsDone = docItems.filter((d) => d.done).length

  let countdown: React.ReactNode
  if (toGo > 1) countdown = <><strong>{toGo}</strong><span>days until departure</span></>
  else if (toGo === 1) countdown = <><strong>1</strong><span>day — you fly tomorrow!</span></>
  else if (toGo === 0) countdown = <><strong>Today</strong><span>is departure day!</span></>
  else if (daysUntil(trip.returns, today) >= 0) countdown = <><strong>Day {1 - toGo}</strong><span>in Ireland</span></>
  else countdown = <><strong>Fáilte abhaile</strong><span>Welcome home!</span></>

  return (
    <section className="ilpo-wrap">
      <Topbar email={email} admin={admin} />

      {mine.length > 1 && (
        <nav className="ilb-chips ilpo-switch" aria-label="Choose a student">
          {mine.map((e) => (
            <Link key={e.id} href={`/portal/?s=${e.id}`} className={`ilb-chip${e.id === enrollment.id ? ' is-active' : ''}`}>
              {e.student.firstName} {e.student.lastName}
            </Link>
          ))}
        </nav>
      )}

      {trip.announcements && <div className="ilpo-announce" role="note"><strong>Update from the ILE team:</strong> {trip.announcements}</div>}
      {justPaid && <div className="ilpo-success">Thank you — your payment went through and is shown below. A receipt is on its way from Stripe.</div>}

      <header className="ilpo-hero">
        <div className="ilpo-hero-id">
          <Link href={`/portal/documents/?s=${enrollment.id}`} className="ilpo-avatar" title={photo ? `${name}` : `Add a photo of ${name}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- private file; must not pass through the public image cache */}
            {photo ? <img src={`/portal/file/${photo.id}/`} alt={name} /> : <span aria-hidden="true">{name.slice(0, 1)}</span>}
          </Link>
        <div>
          <span className="ilpo-hero-kicker">{trip.name}</span>
          <h1>{name}&apos;s Irish summer</h1>
          <p>{fmt(trip.departs)} – {fmt(trip.returns)} · Waterford · Dublin · Killarney · Galway</p>
        </div>
        </div>
        <div className="ilpo-count">{countdown}</div>
      </header>

      <div className="ilpo-grid">
        {showMoney && (
          <article className="ilpo-card ilpo-pay">
            <h2>Payments</h2>
            <div className="ilpo-pay-sum">
              <div><span>Program price</span><strong>{money(enrollment.price)}</strong></div>
              <div><span>Paid so far</span><strong>{money(paidCents)}</strong></div>
              <div><span>Balance</span><strong className={due ? '' : 'is-zero'}>{money(due)}</strong></div>
            </div>
            <div className="ilpo-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Paid">
              <span style={{ width: `${pct}%` }} />
            </div>
            <ul className="ilpo-sched">
              {sched.map((x) => (
                <li key={x.label}>
                  <div><strong>{x.label}</strong><span>Due {fmt(x.due)}</span></div>
                  <div className="ilpo-sched-right">
                    <span>{money(x.amount)}</span>
                    <em className={`ilpo-chip ilpo-chip--${x.state}`}>{STATE_LABEL[x.state]}</em>
                  </div>
                </li>
              ))}
            </ul>
            {due > 0 && stripeEnabled() && (
              <form action={payOnline} className="ilpo-payform">
                <input type="hidden" name="enrollmentId" value={enrollment.id} />
                <fieldset>
                  <legend>Pay online by card</legend>
                  {nextDue && nextDue.remaining < due && (
                    <label><input type="radio" name="amount" value="next" defaultChecked /> Next payment — {money(nextDue.remaining)}</label>
                  )}
                  <label><input type="radio" name="amount" value="balance" defaultChecked={!nextDue || nextDue.remaining >= due} /> Full balance — {money(due)}</label>
                </fieldset>
                <button type="submit" className="ile-btn ile-btn--primary">Pay securely with Stripe</button>
              </form>
            )}
            {due > 0 && (
              <p className="ilpo-small">Prefer to pay by check? Make it payable to the Irish Life Experience and call 855-IRISH-LIFE or email info@irishlifeexperience.com for the mailing address. Checks appear here once received.</p>
            )}
            {enrollment.payments.length > 0 && (
              <details className="ilpo-history">
                <summary>Payment history ({enrollment.payments.length})</summary>
                <ul>
                  {[...enrollment.payments].sort((a, b) => b.date.localeCompare(a.date)).map((p) => (
                    <li key={p.id}><span>{fmt(p.date)}</span><span>{p.method === 'card' ? 'Card' : p.method === 'check' ? 'Check' : p.method === 'transfer' ? 'Bank transfer' : 'Payment'}{p.note ? ` · ${p.note}` : ''}</span><strong>{money(p.amount)}</strong></li>
                  ))}
                </ul>
              </details>
            )}
          </article>
        )}

        <article className="ilpo-card ilpo-docs">
          <h2>Forms &amp; documents <span className="ilpo-count-small">{docsDone}/{docItems.length}</span></h2>
          <ul className="ilpo-check">
            {docItems.map((d) => (
              <li key={d.label} className={d.done ? 'is-done' : ''}>
                <span className="ilpo-tick" aria-hidden="true">{d.done ? '✓' : ''}</span>
                <span>{d.label}</span>
                <span className="ilpo-sr">{d.done ? 'done' : 'to do'}</span>
              </li>
            ))}
          </ul>
          <div className="ilpo-docs-actions">
            <Link href={`/portal/documents/?s=${enrollment.id}`} className="ile-btn ile-btn--primary ile-btn--sm">Upload forms &amp; documents</Link>
            <Link href={`/portal/medical/?s=${enrollment.id}`} className="ile-btn ile-btn--ghost ile-btn--sm">{enrollment.medical ? 'Update' : 'Add'} medical info</Link>
          </div>
        </article>

        <article className="ilpo-card">
          <h2>Before you go <span className="ilpo-count-small">{doneCount}/{enrollment.checklist.length}</span></h2>
          <ul className="ilpo-check">
            {enrollment.checklist.map((c) => (
              <li key={c.key} className={c.done ? 'is-done' : ''}>
                <span className="ilpo-tick" aria-hidden="true">{c.done ? '✓' : ''}</span>
                <span>{c.label}{c.done && c.doneAt ? <em> · received {fmtShort(c.doneAt)}</em> : null}</span>
                <span className="ilpo-sr">{c.done ? 'done' : 'to do'}</span>
              </li>
            ))}
          </ul>
          <p className="ilpo-small">Questions about a form? Email info@irishlifeexperience.com.</p>
        </article>

        <article className="ilpo-card">
          <h2>Flights</h2>
          <dl className="ilpo-dl">
            <dt>Outbound · {fmtShort(trip.departs)}</dt><dd>{trip.outboundFlight}</dd>
            <dt>Return · {fmtShort(trip.returns)}</dt><dd>{trip.returnFlight}</dd>
            {enrollment.connectingFrom && <><dt>{name}&apos;s connection</dt><dd>{enrollment.connectingFrom}. ILE counselors meet connecting students after security at Logan.</dd></>}
          </dl>
          {enrollment.roommateNotes && <><h3 className="ilpo-h3">Notes for {name}</h3><p className="ilpo-note">{enrollment.roommateNotes}</p></>}
        </article>

        <article className="ilpo-card">
          <h2>Coming up</h2>
          {upcomingDates.length ? (
            <ul className="ilpo-dates">
              {upcomingDates.map((d) => (
                <li key={d.date + d.label}><time dateTime={d.date}><b>{parts(d.date).day}</b>{parts(d.date).month.slice(0, 3)}</time><span>{d.label}<em>{daysUntil(d.date, today) === 0 ? 'Today' : `in ${daysUntil(d.date, today)} days`}</em></span></li>
              ))}
            </ul>
          ) : <p className="ilpo-muted">No upcoming dates.</p>}
        </article>
      </div>

      <article className="ilpo-card ilpo-itin">
        <h2>Itinerary</h2>
        <ol className="ilpo-timeline">
          {trip.itinerary.map((d, i) => (
            <li key={i}>
              <time dateTime={d.date}>{fmtShort(d.date)}</time>
              <div>
                <span className="ilpo-base">{d.base}</span>
                <strong>{d.title}</strong>
                {d.details && <p>{d.details}</p>}
              </div>
            </li>
          ))}
        </ol>
        <p className="ilpo-small">Plans can shift with weather and tour availability — this page always shows the latest version.</p>
      </article>

      <div className="ilpo-grid ilpo-grid--2">
        <article className="ilpo-card">
          <h2>Packing list</h2>
          <ul className="ilpo-list">{trip.packing.map((p) => <li key={p}>{p}</li>)}</ul>
          <p className="ilpo-small">More answers in the <Link href="/parents/faq/">Parent FAQ</Link>.</p>
        </article>
        <article className="ilpo-card">
          <h2>Who to contact</h2>
          <ul className="ilpo-contacts">
            {trip.contacts.map((c) => (
              <li key={c.name}>
                <strong>{c.name}</strong><span>{c.role}</span>
                {c.phone && <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a>}
                {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
              </li>
            ))}
          </ul>
        </article>
      </div>
    </section>
  )
}

function Topbar({ email, admin }: { email: string; admin: boolean }) {
  return (
    <div className="ilpo-top">
      <span>Signed in as <strong>{email}</strong></span>
      <div className="ilpo-top-actions">
        {admin && <Link href="/portal/admin/" className="ile-btn ile-btn--ghost ile-btn--sm">Admin</Link>}
        <form action={signOut}><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Sign out</button></form>
      </div>
    </div>
  )
}
