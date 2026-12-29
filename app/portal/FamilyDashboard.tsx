import Link from 'next/link'
import { isGuardian, paidTotal, balance, scheduleStatus, daysUntil, isoToday, money, checksOnTheWay, officeAddress } from '@/lib/portal/store'
import { stripeEnabled, publishableKey } from '@/lib/portal/stripe'
import PayOnline from './PayOnline'
import { signOut, signOutEverywhere } from '@/lib/portal/actions'
import { parts } from '@/lib/program'
import { REQUIRED_ONLINE, medicalComplete, onlineDone } from '@/lib/portal/online'
import type { Enrollment, Trip } from '@/lib/portal/types'

// The family dashboard itself. Families see it at /portal/; staff see the same
// thing read-only at /staff/students/<id>/preview/ (preview = true).

const fmt = (iso: string) => { const p = parts(iso); return `${p.month} ${p.day}, ${p.year}` }
const fmtShort = (iso: string) => { const p = parts(iso); return `${p.weekday.slice(0, 3)}, ${p.month.slice(0, 3)} ${p.day}` }
const STATE_LABEL = { paid: 'Paid', partial: 'Part Paid', due: 'Upcoming', overdue: 'Past Due' } as const

export default function FamilyDashboard({ enrollment, trip, siblings = [], email = '', preview = false, justPaid = false }: {
  enrollment: Enrollment
  trip: Trip
  siblings?: Enrollment[]
  email?: string
  preview?: boolean
  justPaid?: false | 'recorded' | 'processing'
}) {
  const today = isoToday()
  const toGo = daysUntil(trip.departs, today)
  const showMoney = preview || isGuardian(enrollment, email)
  const sched = scheduleStatus(enrollment, today)
  const paidCents = paidTotal(enrollment)
  const due = balance(enrollment)
  const pct = enrollment.price ? Math.min(100, Math.round((paidCents / enrollment.price) * 100)) : 0
  const nextDue = sched.find((x) => x.remaining > 0)
  const checklist = enrollment.checklist.filter((c) => !c.staffOnly)
  const doneCount = checklist.filter((c) => c.done).length
  const upcomingDates = trip.importantDates.filter((d) => d.date >= today).slice(0, 5)
  const name = enrollment.student.firstName
  const uploads = enrollment.uploads ?? []
  const photo = uploads.filter((u) => u.kind === 'photo').at(-1)
  const has = (kind: string, formId?: string) => uploads.some((u) => u.kind === kind && (!formId || u.formId === formId))
  const docItems = [
    ...REQUIRED_ONLINE.map((f) => ({ label: f.title, done: onlineDone(enrollment, f.id) })),
    { label: 'Medical Form', done: medicalComplete(enrollment) },
    ...trip.forms.filter((f) => f.required).map((f) => ({ label: f.title, done: has('form', f.id) })),
    { label: 'Passport Photo Page', done: has('passport') },
    { label: `Current Headshot of ${name}`, done: has('photo') },
    { label: 'Health Insurance Proof', done: has('insurance') },
    { label: 'UK ETA Approval', done: has('eta') },
  ].sort((a, b) => a.label.localeCompare(b.label))
  const docsDone = docItems.filter((d) => d.done).length

  // Group the flat souvenir list into { heading, items } for display.
  const souvenirGroups: { heading: string; items: { name: string; price?: string }[] }[] = []
  for (const s of trip.souvenirs ?? []) {
    if (s.group) souvenirGroups.push({ heading: s.group, items: [] })
    else if (s.name) {
      if (!souvenirGroups.length) souvenirGroups.push({ heading: '', items: [] })
      souvenirGroups[souvenirGroups.length - 1].items.push({ name: s.name, price: s.price })
    }
  }
  for (const g of souvenirGroups) g.items.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
  const hasSouvenirs = souvenirGroups.some((g) => g.items.length)

  let countdown: React.ReactNode
  if (toGo > 1) countdown = <><strong>{toGo}</strong><span>Days Until Departure</span></>
  else if (toGo === 1) countdown = <><strong>1</strong><span>day, you fly tomorrow!</span></>
  else if (toGo === 0) countdown = <><strong>Today</strong><span>is departure day!</span></>
  else if (daysUntil(trip.returns, today) >= 0) countdown = <><strong>Day {1 - toGo}</strong><span>in Ireland</span></>
  else countdown = <><strong>Fáilte abhaile</strong><span>Welcome home!</span></>

  return (
    <section className="ilpo-wrap">
      {preview ? (
        <div className="ilpo-announce ilpo-preview"><strong>Staff preview:</strong> This is exactly what {enrollment.student.firstName}&apos;s family sees. Buttons are switched off here.</div>
      ) : <Topbar email={email} />}

      {!preview && siblings.length > 1 && (
        <nav className="ilb-chips ilpo-switch" aria-label="Choose a student">
          {siblings.map((e) => (
            <Link key={e.id} href={`/portal/?s=${e.id}`} className={`ilb-chip${e.id === enrollment.id ? ' is-active' : ''}`}>
              {e.student.firstName} {e.student.lastName}
            </Link>
          ))}
        </nav>
      )}

      {trip.announcements && <div className="ilpo-announce" role="note"><strong>Update from the ILE Team:</strong> {trip.announcements}</div>}
      {justPaid === 'recorded' && <div className="ilpo-success">Thank you. Your payment went through and is shown below. A receipt is on its way from Stripe.</div>}
      {justPaid === 'processing' && <div className="ilpo-success">Thank you. Your bank payment is on its way. Bank transfers take a few business days to clear; it will show here as soon as it does.</div>}

      <header className="ilpo-hero">
        <div className="ilpo-hero-id">
          <Link href={preview ? `/staff/students/${enrollment.id}/` : `/portal/documents/?s=${enrollment.id}`} className="ilpo-avatar" title={photo ? `${name}` : `Add a photo of ${name}`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- private file; must not pass through the public image cache */}
            {photo ? <img src={`/portal/file/${photo.id}/`} alt={name} /> : <span aria-hidden="true">{name.slice(0, 1)}</span>}
          </Link>
        <div>
          <span className="ilpo-hero-kicker">{trip.name}</span>
          <h1>{name}&apos;s Irish Summer</h1>
          <p>{fmt(trip.departs)}-{fmt(trip.returns)} · Waterford · Dublin · Killarney · Galway</p>
        </div>
        </div>
        <div className="ilpo-count">{countdown}</div>
      </header>

      {/* Two independent columns, so a tall card on one side never leaves a gap on the other. */}
      <article className="ilpo-card ilpo-byg">
        <h2>Before You Go <span className="ilpo-count-small">{doneCount}/{checklist.length}</span></h2>
        <ul className="ilpo-check ilpo-check--cols">
          {checklist.map((c) => (
            <li key={c.key} className={c.done ? 'is-done' : ''}>
              <span className="ilpo-tick" aria-hidden="true">{c.done ? '✓' : ''}</span>
              <span>{c.label}{c.done && c.doneAt ? <em> · Received {fmtShort(c.doneAt)}</em> : null}</span>
              <span className="ilpo-sr">{c.done ? 'done' : 'to do'}</span>
            </li>
          ))}
        </ul>
        <p className="ilpo-small">Questions about a form? E-mail info@irishlifeexperience.com.</p>
      </article>

      {/* Balanced flow: the browser evens the two columns, so no tall card leaves a void beside it. */}
      <div className="ilpo-flow">
          {showMoney && (
            <article className="ilpo-card ilpo-pay">
              <h2>Trip Charges</h2>
              <div className="ilpo-pay-sum">
                <div><span>{enrollment.adjustments?.length ? 'Your Price' : 'Program Price'}</span><strong>{money(enrollment.price)}</strong></div>
                <div><span>Paid So Far</span><strong>{money(paidCents)}</strong></div>
                <div><span>Balance</span><strong className={due ? '' : 'is-zero'}>{money(due)}</strong></div>
              </div>
              {(enrollment.adjustments?.length ?? 0) > 0 && (
                <ul className="ilpo-adj-list">
                  <li><span>Program Price</span><span>{money(enrollment.basePrice ?? enrollment.price)}</span></li>
                  {enrollment.adjustments!.map((a) => <li key={a.id}><span>{a.label}</span><span>{a.kind === 'charge' ? '+' : '−'}{money(a.amount)}</span></li>)}
                </ul>
              )}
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
              {enrollment.payments.length > 0 && (
                <details className="ilpo-history">
                  <summary>Payment History ({enrollment.payments.length})</summary>
                  <ul>
                    {[...enrollment.payments].sort((a, b) => b.date.localeCompare(a.date)).map((p) => (
                      <li key={p.id}><span>{fmt(p.date)}</span><span>{p.method === 'card' ? 'Card' : p.method === 'check' ? 'Check' : p.method === 'transfer' ? 'Bank Transfer' : p.method === 'scholarship' ? 'Scholarship' : 'Payment'}{p.note ? ` · ${p.note}` : ''}</span><strong>{money(p.amount)}</strong></li>
                    ))}
                  </ul>
                </details>
              )}
              {checksOnTheWay(enrollment).length > 0 && (
                <div className="ilpo-checks-way">
                  {checksOnTheWay(enrollment).map((c) => <span key={c.id}>✉️ Check for <strong>{money(c.amount)}</strong> mailed {fmt(c.mailedOn)}{c.checkNumber ? ` (#${c.checkNumber})` : ''}: On its way. We&apos;ll mark it paid when it arrives.</span>)}
                </div>
              )}
              {due === 0 && <p className="ilpo-success" style={{ marginTop: 14 }}>Paid in full. Thank you!</p>}
            </article>
          )}
          {showMoney && due > 0 && !preview && (
            <article className="ilpo-card ilpo-paycard" id="make-a-payment">
              <h2>Make a Payment</h2>
              <PayOnline
                enrollmentId={enrollment.id}
                publishableKey={publishableKey()}
                online={stripeEnabled()}
                mailingAddress={officeAddress(trip)}
                finalDue={sched.length ? fmt(sched[sched.length - 1].due) : undefined}
                options={[
                  ...(nextDue && nextDue.remaining < due ? [{ value: 'next' as const, label: `Next Payment (${nextDue.label}, Due ${fmt(nextDue.due)})`, amount: nextDue.remaining }] : []),
                  { value: 'balance' as const, label: 'Pay the Full Balance', amount: due },
                ]}
              />
            </article>
          )}
          <article className="ilpo-card ilpo-docs">
            <h2>Forms and Documents <span className="ilpo-count-small">{docsDone}/{docItems.length}</span></h2>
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
              <Link href={`/portal/documents/?s=${enrollment.id}${preview ? '&preview=1' : ''}`} className="ile-btn ile-btn--primary ile-btn--sm">{preview ? 'See the Forms (Read-Only)' : <>Complete Forms and Documents</>}</Link>
            </div>
          </article>
          <article className="ilpo-card">
            <h2>Flights</h2>
            <dl className="ilpo-dl">
              <dt>Outbound · {fmtShort(trip.departs)}</dt><dd>{trip.outboundFlight}</dd>
              <dt>Return · {fmtShort(trip.returns)}</dt><dd>{trip.returnFlight}</dd>
              {enrollment.connectingFrom && <><dt>{name}&apos;s Connection</dt><dd>{enrollment.connectingFrom}. ILE counselors meet connecting students after security at Logan.</dd></>}
            </dl>
            {enrollment.roommateNotes && <><h3 className="ilpo-h3">Notes for {name}</h3><p className="ilpo-note">{enrollment.roommateNotes}</p></>}
          </article>
          <article className="ilpo-card">
            <h2>Coming Up</h2>
            {upcomingDates.length ? (
              <ul className="ilpo-dates">
                {upcomingDates.map((d) => (
                  <li key={d.date + d.label}><time dateTime={d.date}><b>{parts(d.date).day}</b>{parts(d.date).month.slice(0, 3)}</time><span>{d.label}<em>{daysUntil(d.date, today) === 0 ? 'Today' : `In ${daysUntil(d.date, today)} Days`}</em></span></li>
                ))}
              </ul>
            ) : <p className="ilpo-muted">No upcoming dates.</p>}
          </article>
      </div>

      {/* Full width: the itinerary timeline reads better across the whole page. */}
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
        <p className="ilpo-small">Plans can shift with weather and tour availability. About three weeks before departure, each student receives a detailed Travel App with their full day-to-day itinerary.</p>
      </article>

      {hasSouvenirs && (
        <article className="ilpo-card ilpo-souvenirs">
          <h2>Souvenir Guide</h2>
          <p className="ilpo-small">Fun things to bring home, with rough prices in euro. Your spending money covers these, plus day-to-day extras. Tap a category to open it.</p>
          <div className="ilpo-souv">
            {souvenirGroups.filter((g) => g.items.length).map((g, gi) => (
              <details className="ilpo-souv-group" key={g.heading || gi} open={gi === 0}>
                <summary className="ilpo-souv-h">{g.heading || 'Souvenirs'}<span className="ilpo-souv-count">{g.items.length}</span></summary>
                <ul>
                  {g.items.map((it, i) => (
                    <li key={i}><span>{it.name}</span>{it.price && <strong>{it.price}</strong>}</li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </article>
      )}

      <article className="ilpo-card ilpo-contact">
        <span className="ile-script">Go raibh maith agaibh!</span>
        <h2>We&apos;re Here to Help</h2>
        <p className="ilpo-contact-intro">Questions about forms, packing, payments, or anything at all? Give us a shout. We&apos;d love to hear from you, and no question is too small.</p>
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
    </section>
  )
}

export function Topbar({ email }: { email: string }) {
  return (
    <div className="ilpo-top">
      <span>Signed in as <strong>{email}</strong></span>
      <div className="ilpo-top-actions">
        <form action={signOut}><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Sign Out</button></form>
        <form action={signOutEverywhere}><button type="submit" className="ilpo-linkbtn" title="Ends your sign-in on every phone and computer">Sign Out Everywhere</button></form>
      </div>
    </div>
  )
}
