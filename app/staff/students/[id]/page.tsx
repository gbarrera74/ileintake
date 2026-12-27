import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read, paidTotal, balance, money, scheduleStatus, statusOf, ageAt, checksOnTheWay, isSensitiveUpload, basePriceOf, adjustDelta, ADJUST_KINDS } from '@/lib/portal/store'
import { requireStaff, stepUpOk, stepUpHref, STEPUP_MINUTES } from '@/lib/portal/session'
import { ONLINE_FORMS, medicalComplete, applies, clock, historyYes, passportOf, sectionsFor } from '@/lib/portal/online'
import { audit } from '@/lib/portal/audit'
import ReleaseText from '@/app/portal/forms/ReleaseText'
import StaffNav from '../../StaffNav'
import { resolvePaymentAlert, saveEnrollment, addPayment, deletePayment, editPayment, setBasePrice, addAdjustment, removeAdjustment, deleteEnrollment, staffDeleteUpload, sendWelcomeEmail, setStatus, setOriginalReceived, setRemindersPaused, remindNow, reopenRelease, receiveCheck, dismissCheck } from '@/lib/portal/actions'
import { testMode } from '@/lib/portal/testmode'
import { openAlerts } from '@/lib/portal/stripe'

export const metadata: Metadata = { title: 'Manage student' }

const dollars = (c: number) => (c / 100).toFixed(2)
const METHOD: Record<string, string> = { check: 'Check', card: 'Card', transfer: 'Bank transfer', scholarship: 'Scholarship / donation', other: 'Other' }

export default async function ManageEnrollment({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; welcome?: string; status?: string; reminder?: string; price?: string }> }) {
  const staff = await requireStaff()
  const { id } = await params
  const { saved, welcome, status, reminder, price: priceMsg } = await searchParams
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e) notFound()
  const who = `${e.student.firstName} ${e.student.lastName}`
  const verified = await stepUpOk()
  const here = stepUpHref(`/staff/students/${e.id}/`)
  await audit(staff, 'opened student record', who)
  if (verified && (e.medical || e.online?.passport)) await audit(staff, 'viewed medical and passport details', who)
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  const uploads = e.uploads ?? []
  const photo = uploads.filter((u) => u.kind === 'photo').at(-1)
  const m = e.medical
  const KIND: Record<string, string> = { passport: 'Passport', photo: 'Headshot', insurance: 'Insurance', eta: 'UK ETA', other: 'Other' }
  const label = (u: (typeof uploads)[number]) => u.kind === 'form' ? trip.forms.find((f) => f.id === u.formId)?.title ?? 'Form (removed)' : KIND[u.kind]
  const blank = { name: '', email: '', phone: '', relation: '' }
  const g = [{ ...blank, relation: 'Mother', ...e.guardians[0] }, { ...blank, relation: 'Father', ...e.guardians[1] }]
  const p = e.profile ?? {}
  const st = statusOf(e)
  const age = ageAt(p.birthdate, trip.departs)
  const sched = scheduleStatus(e)
  const withdrawn = st === 'withdrawn'
  const applicant = st === 'applicant'
  const mailForms = trip.forms.filter((f) => f.returnBy === 'mail')
  const recipients = [...e.guardians.map((x) => x.email), e.student.email].filter(Boolean)
  const when = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const WELCOME: Record<string, string> = {
    sent: `Welcome e-mail sent to ${recipients.join(', ')}.`,
    test: 'Test site: No e-mail was sent. Use "Preview welcome e-mail" to see exactly what the family would get.',
    error: 'The welcome e-mail could not be sent. Please try again in a moment.',
    none: 'No welcome e-mail sent: Add a parent e-mail first (And make sure the student is accepted).',
  }

  return (
    <section className="ilpo-wrap">
      <StaffNav active="students" email={staff} />
      <div className="ilpo-top">
        <span><Link href="/staff/">← All students</Link></span>
        <Link href={`/staff/students/${e.id}/preview/`} className="ile-btn ile-btn--ghost ile-btn--sm">View as Family</Link>
      </div>
      <h1 className="ilpo-h1">{e.student.firstName} {e.student.lastName}</h1>
      <p className="ilpo-small" style={{ marginTop: -6 }}>
        Online forms: <strong>{ONLINE_FORMS.filter((f) => f.required && e.online?.[f.id]).length + (medicalComplete(e) ? 1 : 0)} of {ONLINE_FORMS.filter((f) => f.required).length + 1}</strong> required done{e.online?.credit ? ', plus high school credit' : ''}.
        {' '}<a href="#online-forms">See their answers</a>
      </p>
      {openAlerts(e).map((a) => (
        <div key={a.id} className="ilpo-alert" role="alert">
          <strong>{a.kind === 'failed' ? 'Bank payment failed' : a.kind === 'refund' ? 'Refund' : 'Card dispute'} · {when(a.at)}</strong> {a.note}
          <form action={resolvePaymentAlert} style={{ marginTop: 8 }}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="alertId" value={a.id} /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Mark Handled</button></form>
        </div>
      ))}
      {saved && <div className="ilpo-success">Saved. The family dashboard is updated.</div>}
      {welcome && WELCOME[welcome] && <div className={welcome === 'error' || welcome === 'none' ? 'ilpo-alert' : 'ilpo-success'} role="status">{WELCOME[welcome]}</div>}
      {status && <div className="ilpo-success" role="status">{status === 'withdrawn' ? 'Marked as withdrawn. The family can no longer sign in; their records are kept.' : status === 'accepted-new' ? `${e.student.firstName} is accepted. The family can now sign in.` : 'Restored to accepted. The family can sign in again.'}</div>}

      <div className={`ilpo-card ilpo-status${withdrawn ? ' is-withdrawn' : ''}`}>
        <div className="ilpo-status-main">
          <div>
            <h2 style={{ margin: 0 }}>Status: {withdrawn ? <em className="ilpo-chip ilpo-chip--overdue">Withdrawn</em> : applicant ? <em className="ilpo-chip ilpo-chip--due">Applicant</em> : <em className="ilpo-chip ilpo-chip--paid">Accepted</em>}</h2>
            <p className="ilpo-small" style={{ margin: '6px 0 0' }}>
              {withdrawn
                ? `Withdrawn${e.statusChangedAt ? ` ${when(e.statusChangedAt)}` : ''}. The family can't sign in; records, payments, and files are kept.`
                : applicant ? 'Tracking their application. The family can’t sign in until you accept them.'
                : 'The family can sign in to their dashboard.'}
              {st === 'accepted' && (e.welcomeSentAt ? ` Welcome e-mail sent ${when(e.welcomeSentAt)}.` : ' Welcome e-mail not sent yet.')}
            </p>
          </div>
          <div className="ilpo-status-actions">
            {applicant && (
              <form action={setStatus} className="ilpo-accept">
                <input type="hidden" name="id" value={e.id} />
                <input type="hidden" name="status" value="accepted" />
                <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Accept {e.student.firstName}</button>
                <label className="ilpo-small"><input type="checkbox" name="sendWelcome" defaultChecked /> and send the welcome e-mail</label>
              </form>
            )}
            {st === 'accepted' && (
              <form action={sendWelcomeEmail}>
                <input type="hidden" name="id" value={e.id} />
                <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">{e.welcomeSentAt ? 'Resend Welcome E-mail' : 'Send Welcome E-mail'}</button>
              </form>
            )}
            <Link href={`/staff/students/${e.id}/welcome/`} className="ile-btn ile-btn--ghost ile-btn--sm">Preview Welcome E-mail</Link>
            <form action={setStatus}>
              <input type="hidden" name="id" value={e.id} />
              <input type="hidden" name="status" value={withdrawn ? 'accepted' : 'withdrawn'} />
              <button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">{withdrawn ? 'Restore to Accepted' : applicant ? 'Mark as Withdrawn / Not Accepted' : 'Mark as Withdrawn'}</button>
            </form>
          </div>
        </div>
        {!withdrawn && !trip.mailingAddress && mailForms.length > 0 && <p className="ilpo-small ilpo-warn">Add the office mailing address on the <Link href="/staff/trip/">Trip page</Link> before sending, so the e-mail can tell families where to mail the original forms.</p>}
        {testMode() && <p className="ilpo-small" style={{ marginBottom: 0 }}>Test site: E-mails aren&apos;t sent.</p>}
      </div>

      <div className="ilpo-grid ilpo-grid--2">
        <form action={saveEnrollment} className="ilpo-card ilpo-form">
          <input type="hidden" name="id" value={e.id} />
          <h2>Details</h2>
          <div className="ilpo-form-grid">
            <label>First Name<input name="firstName" className="ilm-input" defaultValue={e.student.firstName} required /></label>
            <label>Last Name<input name="lastName" className="ilm-input" defaultValue={e.student.lastName} required /></label>
            <label>Middle Name<input name="p_middleName" className="ilm-input" defaultValue={p.middleName ?? ''} /></label>
            <label>Program
              <select name="p_program" className="ilm-input" defaultValue={p.program ?? 'ILE'}>
                {[...new Set(['ILE', 'ILE/Junior Counselor', 'GI', 'IW', p.program ?? 'ILE'])].map((x) => <option key={x}>{x}</option>)}
              </select>
            </label>
            <label>Sex<input name="p_sex" className="ilm-input" defaultValue={p.sex ?? ''} /></label>
            <label>Birthdate{age !== undefined ? ` (${age} at departure)` : ''}<input name="p_birthdate" type="date" className="ilm-input" defaultValue={p.birthdate ?? ''} /></label>
            <label>Grade<input name="p_grade" className="ilm-input" defaultValue={p.grade ?? ''} /></label>
            <label>Shirt Size<input name="p_shirt" className="ilm-input" defaultValue={p.shirt ?? ''} /></label>
            <label className="ilpo-span2">School<input name="p_school" className="ilm-input" defaultValue={p.school ?? ''} /></label>
            <label className="ilpo-span2">Student E-mail (Lets the student sign in; they won&apos;t see payments)<input name="studentEmail" type="email" className="ilm-input" defaultValue={e.student.email ?? ''} /></label>
            <label>Student Cell Phone<input name="p_studentPhone" className="ilm-input" defaultValue={p.studentPhone ?? ''} /></label>
            <label>Home Phone<input name="p_homePhone" className="ilm-input" defaultValue={p.homePhone ?? ''} /></label>
            <label className="ilpo-span2">Home Address<input name="p_street" className="ilm-input" defaultValue={p.street ?? ''} /></label>
            <label>City<input name="p_city" className="ilm-input" defaultValue={p.city ?? ''} /></label>
            <div className="ilpo-form-grid ilpo-form-grid--tight">
              <label>State<input name="p_state" className="ilm-input" defaultValue={p.state ?? ''} /></label>
              <label>Zip<input name="p_zip" className="ilm-input" defaultValue={p.zip ?? ''} /></label>
            </div>
            <label className="ilpo-span2">Lives With<input name="p_livesWith" className="ilm-input" defaultValue={p.livesWith ?? ''} placeholder="Both, Mother, Father…" /></label>
          </div>

          <h2>Parents and Guardians</h2>
          <div className="ilpo-form-grid">
            {g.map((x, i) => (
              <div key={i} className="ilpo-guardian ilpo-span2">
                <label>Relation<input name={`g${i + 1}Relation`} className="ilm-input" defaultValue={x.relation ?? ''} /></label>
                <label>Name<input name={`g${i + 1}Name`} className="ilm-input" defaultValue={x.name} /></label>
                <label>E-mail (Signs in)<input name={`g${i + 1}Email`} type="email" className="ilm-input" defaultValue={x.email} /></label>
                <label>Cell Phone<input name={`g${i + 1}Phone`} className="ilm-input" defaultValue={x.phone ?? ''} /></label>
              </div>
            ))}
          </div>

          <h2>Travel</h2>
          <div className="ilpo-form-grid">
            {([['inboundConnecting', 'Inbound Connecting Flight'], ['outboundConnecting', 'Outbound Connecting Flight'], ['extension', 'Extension in Ireland'], ['canBike', 'Can ride a bike?']] as const).map(([k, label]) => (
              <label key={k}>{label}
                <select name={`p_${k}`} className="ilm-input" defaultValue={p[k] ?? ''}>
                  <option value="">-</option><option>Yes</option><option>No</option>
                </select>
              </label>
            ))}
            <label className="ilpo-span2">Connecting Flight Details (Shown to the family)<input name="connectingFrom" className="ilm-input" defaultValue={e.connectingFrom ?? ''} placeholder="e.g. Chicago O'Hare → Boston, AA 1234, lands 2:10 PM" /></label>
          </div>

          <h2>Notes</h2>
          <div className="ilpo-form-grid">
            <label className="ilpo-span2">Fun Fact / From the Application<textarea name="p_funFact" className="ilm-input" rows={2} defaultValue={p.funFact ?? ''} /></label>
            <label className="ilpo-span2">Staff Notes (Never shown to the family)<textarea name="staffNotes" className="ilm-input" rows={3} defaultValue={e.staffNotes ?? ''} /></label>
            <label className="ilpo-span2">Personal Note Shown to the Family<textarea name="roommateNotes" className="ilm-input" rows={2} defaultValue={e.roommateNotes ?? ''} /></label>
            <input type="hidden" name="p_irish" value={p.irish ?? ''} />
          </div>

          <h2>Payment Schedule</h2>
          <p className="ilpo-small" style={{ marginTop: 0 }}>Total owed: <strong>{money(e.price)}</strong>. To change the price or give a scholarship or discount, use <a href="#price">Price and Adjustments</a>; the final payment updates by itself. Edit the dates or split the payments differently here.</p>
          <div className="ilpo-sched-edit">
            {e.schedule.map((s, i) => (
              <div key={i}>
                <input name={`s${i}Label`} className="ilm-input" defaultValue={s.label} aria-label="Installment" />
                <input name={`s${i}Amount`} className="ilm-input" defaultValue={dollars(s.amount)} inputMode="decimal" aria-label="Amount ($)" />
                <input name={`s${i}Due`} type="date" className="ilm-input" defaultValue={s.due} aria-label="Due date" />
              </div>
            ))}
          </div>

          <h2>Checklist</h2>
          <div className="ilpo-checks">
            {e.checklist.map((c) => (
              <label key={c.key}><input type="checkbox" name={`c_${c.key}`} defaultChecked={c.done} /> {c.label}</label>
            ))}
          </div>
          <button type="submit" className="ile-btn ile-btn--primary">Save Changes</button>
        </form>

        <div>
          <div className="ilpo-card" id="price">
            <h2>Price and Adjustments</h2>
            {priceMsg === 'saved' && <div className="ilpo-success" role="status">Price updated. The final payment and the family&apos;s dashboard now match.</div>}
            {priceMsg === 'payment' && <div className="ilpo-success" role="status">Payment updated.</div>}
            {priceMsg === 'bad' && <div className="ilpo-alert" role="alert">That didn&apos;t look right. Check the amount and try again.</div>}
            <table className="ilpo-table ilpo-table--tight">
              <tbody>
                <tr><td>Program price</td><td className="ilad-num" style={{ textAlign: 'right' }}>{money(basePriceOf(e))}</td><td /></tr>
                {(e.adjustments ?? []).map((a) => (
                  <tr key={a.id}>
                    <td>{a.label}<span className="ilad-sub">{ADJUST_KINDS[a.kind]} · added {a.at.slice(0, 10)} by {a.by}</span></td>
                    <td className="ilad-num" style={{ textAlign: 'right', color: adjustDelta(a) < 0 ? 'var(--ile-green-700)' : undefined }}>{adjustDelta(a) < 0 ? '−' : '+'}{money(a.amount)}</td>
                    <td><form action={removeAdjustment}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="adjustmentId" value={a.id} /><button className="ilpo-linkbtn" type="submit">Remove</button></form></td>
                  </tr>
                ))}
                <tr><td><strong>Total this family owes</strong></td><td className="ilad-num" style={{ textAlign: 'right' }}><strong>{money(e.price)}</strong></td><td /></tr>
              </tbody>
            </table>
            <details className="ilpo-adj">
              <summary>Give a scholarship, discount, or donation, or add a charge</summary>
              <form action={addAdjustment} className="ilpo-form">
                <input type="hidden" name="id" value={e.id} />
                <div className="ilpo-form-grid">
                  <label>Type
                    <select name="kind" className="ilm-input" defaultValue="scholarship">
                      <option value="scholarship">Scholarship (Lowers the price)</option>
                      <option value="donation">Donation (Lowers the price)</option>
                      <option value="discount">Discount (Lowers the price)</option>
                      <option value="charge">Extra Charge (Raises the price)</option>
                    </select>
                  </label>
                  <label>Amount ($)<input name="amount" className="ilm-input" inputMode="decimal" required /></label>
                  <label className="ilpo-span2">Description (The family sees this)<input name="label" className="ilm-input" placeholder="e.g. Rotary Club scholarship" maxLength={120} /></label>
                </div>
                <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Apply to {e.student.firstName}&apos;s Price</button>
              </form>
            </details>
            <details className="ilpo-adj">
              <summary>Change the program price ({money(basePriceOf(e))})</summary>
              <form action={setBasePrice} className="ilpo-form">
                <input type="hidden" name="id" value={e.id} />
                <label>Program price before adjustments ($)<input name="basePrice" className="ilm-input" defaultValue={dollars(basePriceOf(e))} inputMode="decimal" required /></label>
                <p className="ilpo-small">For example $6,050 for the early-bird rate. Scholarships and discounts above still apply.</p>
                <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Save Price</button>
              </form>
            </details>
          </div>

          <div className="ilpo-card">
            <h2>Payments</h2>
            <div className="ilpo-pay-sum">
              <div><span>Price</span><strong>{money(e.price)}</strong></div>
              <div><span>Paid</span><strong>{money(paidTotal(e))}</strong></div>
              <div><span>Balance</span><strong>{money(balance(e))}</strong></div>
            </div>
            <ul className="ilpo-sched">
              {sched.map((s) => <li key={s.label}><div><strong>{s.label}</strong><span>Due {s.due}</span></div><div className="ilpo-sched-right"><span>{money(s.amount)}</span><em className={`ilpo-chip ilpo-chip--${s.state}`}>{s.state}</em></div></li>)}
            </ul>
            {e.payments.length > 0 && (
              <table className="ilpo-table ilpo-table--tight">
                <tbody>
                  {e.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{p.date}</td><td>{METHOD[p.method] ?? p.method}{p.note ? ` · ${p.note}` : ''}</td><td>{money(p.amount)}</td>
                      <td>
                        {p.stripeSessionId ? <span className="ilad-sub">Online</span> : p.donationId ? <span className="ilad-sub">From Donations</span> : (
                          <details className="ilpo-pay-edit">
                            <summary>Edit</summary>
                            <form action={editPayment} className="ilpo-form">
                              <input type="hidden" name="id" value={e.id} /><input type="hidden" name="paymentId" value={p.id} />
                              <label>Amount ($)<input name="amount" className="ilm-input" defaultValue={dollars(p.amount)} inputMode="decimal" required /></label>
                              <label>Date<input name="date" type="date" className="ilm-input" defaultValue={p.date} /></label>
                              <label>Method
                                <select name="method" className="ilm-input" defaultValue={p.method}>
                                  {Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                </select>
                              </label>
                              <label>Note<input name="note" className="ilm-input" defaultValue={p.note ?? ''} /></label>
                              <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Save Payment</button>
                            </form>
                            <form action={deletePayment}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="paymentId" value={p.id} /><button className="ilpo-linkbtn" type="submit">Remove This Payment</button></form>
                          </details>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {checksOnTheWay(e).length > 0 && (
            <div className="ilpo-card ilpo-checks-card" id="checks">
              <h2>Checks on the Way</h2>
              <p className="ilpo-small" style={{ marginTop: 0 }}>The family says these are in the mail. When one arrives, record it here and it&apos;s added to their payments.</p>
              {checksOnTheWay(e).map((c) => (
                <div key={c.id} className="ilpo-check-row">
                  <div><strong>{money(c.amount)}</strong> mailed {c.mailedOn}{c.checkNumber ? ` · check #${c.checkNumber}` : ''}<span className="ilad-sub">Reported by {c.reportedBy} on {c.reportedAt.slice(0, 10)}{c.note ? ` · “${c.note}”` : ''}</span></div>
                  <form action={receiveCheck} className="ilpo-check-receive">
                    <input type="hidden" name="id" value={e.id} /><input type="hidden" name="noticeId" value={c.id} />
                    <label className="ilpo-sr" htmlFor={`amt-${c.id}`}>Amount Received</label>
                    <input id={`amt-${c.id}`} name="amount" className="ilm-input" defaultValue={(c.amount / 100).toFixed(2)} inputMode="decimal" />
                    <label className="ilpo-sr" htmlFor={`date-${c.id}`}>Date Received</label>
                    <input id={`date-${c.id}`} name="date" type="date" className="ilm-input" defaultValue={new Date().toISOString().slice(0, 10)} />
                    <button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Record as Received</button>
                  </form>
                  <form action={dismissCheck}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="noticeId" value={c.id} /><button type="submit" className="ilpo-linkbtn">Remove</button></form>
                </div>
              ))}
            </div>
          )}

          {st === 'accepted' && balance(e) > 0 && (
            <div className="ilpo-card" id="reminders">
              <h2>Payment Reminders</h2>
              {reminder && <div className={reminder === 'error' ? 'ilpo-alert' : 'ilpo-success'} role="status">{reminder === 'sent' ? 'Reminder sent.' : reminder === 'test' ? 'Test site: Reminder recorded, not e-mailed.' : reminder === 'error' ? 'The reminder could not be sent. Please try again.' : 'Nothing to remind about.'}</div>}
              <p className="ilpo-small" style={{ marginTop: 0 }}>
                {e.remindersPaused ? 'Automatic reminders are paused for this family.' : 'Parents get automatic reminders before each payment is due.'}
                {Object.keys(e.remindersSent ?? {}).length > 0 && <> Last sent {Object.values(e.remindersSent!).sort().at(-1)!.slice(0, 10)}.</>}
              </p>
              <div className="ilad-head-actions">
                <form action={remindNow}><input type="hidden" name="id" value={e.id} /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Send a Reminder Now</button></form>
                <form action={setRemindersPaused}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="paused" value={e.remindersPaused ? '0' : '1'} /><button type="submit" className="ilpo-linkbtn">{e.remindersPaused ? 'Resume Automatic Reminders' : 'Pause Automatic Reminders'}</button></form>
              </div>
            </div>
          )}

          <form action={addPayment} className="ilpo-card ilpo-form">
            <input type="hidden" name="id" value={e.id} />
            <h2>Record a Payment</h2>
            <div className="ilpo-form-grid">
              <label>Amount ($)<input name="amount" className="ilm-input" inputMode="decimal" required /></label>
              <label>Date Received<input name="date" type="date" className="ilm-input" /></label>
              <label>Method
                <select name="method" className="ilm-input" defaultValue="check">
                  <option value="check">Check</option><option value="transfer">Bank Transfer</option><option value="card">Card (By Phone)</option><option value="scholarship">Scholarship or Donation Money Received (No Payment E-mail)</option><option value="other">Other</option>
                </select>
              </label>
              <label>Note (E.g. check #)<input name="note" className="ilm-input" /></label>
            </div>
            <button type="submit" className="ile-btn ile-btn--primary">Add Payment</button>
          </form>

          <div className="ilpo-card">
            <h2>Medical Form</h2>
            {!verified ? (
              <p className="ilpo-muted">Medical details and passport information are locked. <Link href={here}>Confirm with your authenticator</Link> to open them for {STEPUP_MINUTES} minutes.</p>
            ) : m ? (
              <dl className="ilpo-dl">
                <dt>Allergies</dt><dd>{m.allergies || '-'}</dd>
                <dt>Medications</dt><dd className="ilpo-pre">{m.medications || '-'}</dd>
                <dt>Conditions</dt><dd>{historyYes(m).length > 0 && <strong>{historyYes(m).join(', ')}<br /></strong>}{m.conditions || (historyYes(m).length ? '' : '-')}</dd>
                <dt>Dietary</dt><dd>{m.dietary || '-'}</dd>
                <dt>Doctor</dt><dd>{[m.doctorName, m.doctorPhone].filter(Boolean).join(' · ') || '-'}</dd>
                <dt>Insurance</dt><dd>{[m.insuranceProvider, m.insurancePolicy, m.full?.insurancePhone, m.full && `Covers Overseas: ${m.full.overseasCover}`].filter(Boolean).join(' · ') || '-'}</dd>
                <dt>Emergency Contacts</dt><dd>{m.emergency.map((c) => `${c.name}${c.relation ? ` (${c.relation})` : ''} ${c.phone}`).join(' · ') || '-'}</dd>
                {m.full && <>
                  <dt>Tetanus Immunization</dt><dd>{m.full.tetanus}</dd>
                  <dt>Counseling</dt><dd>Past Two Years: {m.full.counselingPast} · Current: {m.full.counselingNow}{[m.full.counselingReason, m.full.counselingHowLong, m.full.counselorName, m.full.counselorClinic, m.full.counselorPhone, m.full.counselorRelease && `Release of Information Arranged: ${m.full.counselorRelease}`].filter(Boolean).map((x) => ` · ${x}`)}</dd>
                  <dt>Signed</dt><dd>{m.full.studentSignature} and {m.full.parentSignature}, {when(m.full.signedAt)}</dd>
                </>}
                <dt>Treatment Consent</dt><dd>{m.consentTreatment ? 'Given' : 'Not Given'}</dd>
                {m.otherNotes && <><dt>Other</dt><dd>{m.otherNotes}</dd></>}
              </dl>
            ) : <p className="ilpo-muted">The family hasn&apos;t filled this in yet.</p>}
            {verified && m && <p className="ilpo-small">Updated {m.updatedAt.slice(0, 10)} by {m.updatedBy}</p>}
          </div>

          <div className="ilpo-card" id="online-forms">
            <h2>Online Forms</h2>
            {ONLINE_FORMS.map((f) => {
              const got = e.online?.[f.id]
              return (
                <details key={f.id} className="ilpo-online">
                  <summary><strong>{f.title}</strong> {got ? <em className="ilpo-chip ilpo-chip--paid">{f.id === 'release' ? 'Signed' : 'Received'} {when(got.submittedAt)}</em> : <em className={`ilpo-chip ilpo-chip--${f.required ? 'partial' : 'due'}`}>{f.required ? 'Waiting' : 'Not Requested'}</em>}</summary>
                  {!got ? <p className="ilpo-small">The family hasn&apos;t submitted this yet.</p>
                    : f.id === 'passport' && !verified ? <p className="ilpo-small">🔒 <Link href={here}>Confirm with your authenticator</Link> to see passport details.</p>
                    : (
                      <>
                        {sectionsFor(f.id, trip).map((s) => {
                          const rows = s.fields.filter((x) => applies(x, got.answers) && got.answers[x.name])
                          return rows.length > 0 && <dl key={s.title} className="ilpo-dl"><dt className="ilpo-online-head">{s.title}</dt>{rows.map((x) => <div key={x.name}><dt>{x.label}</dt><dd>{x.type === 'time' ? clock(got.answers[x.name]) : got.answers[x.name]}</dd></div>)}</dl>
                        })}
                        <p className="ilpo-small">Submitted {new Date(got.submittedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York' })} ET, signed in as {got.submittedBy}.</p>
                        {got.terms && (
                          <>
                            <details className="ilpo-online"><summary>The Exact Text They Signed</summary><ReleaseText blocks={got.terms} /></details>
                            <form action={reopenRelease}><input type="hidden" name="id" value={e.id} /><button type="submit" className="ilpo-linkbtn">Clear This Signature so They Can Sign Again</button></form>
                          </>
                        )}
                      </>
                    )}
                </details>
              )
            })}
            {!e.online?.passport && verified && passportOf(e).name && <p className="ilpo-small">Passport entered earlier: {passportOf(e).name}{passportOf(e).expiry ? `, expires ${passportOf(e).expiry}` : ''}.</p>}
          </div>

          {mailForms.length > 0 && (
            <div className="ilpo-card" id="documents">
              <h2>Originals by Mail</h2>
              <p className="ilpo-small" style={{ marginTop: 0 }}>Tick each one when the signed original arrives. The family&apos;s dashboard shows it as received.</p>
              <ul className="ilpo-originals">
                {mailForms.map((f) => {
                  const got = e.originals?.[f.id]
                  return (
                    <li key={f.id}>
                      <div><strong>{f.title}</strong>{f.notarize && <span className="ilpo-small"> · Notarized</span>}<br />
                        {got ? <em className="ilpo-chip ilpo-chip--paid">Received {got}</em> : <em className="ilpo-chip ilpo-chip--partial">Waiting</em>}</div>
                      <form action={setOriginalReceived}>
                        <input type="hidden" name="id" value={e.id} />
                        <input type="hidden" name="formId" value={f.id} />
                        <input type="hidden" name="received" value={got ? '0' : '1'} />
                        {!got && <input type="date" name="date" className="ilm-input" aria-label="Date Received" defaultValue={new Date().toISOString().slice(0, 10)} />}
                        <button type="submit" className={got ? 'ilpo-linkbtn' : 'ile-btn ile-btn--primary ile-btn--sm'}>{got ? 'Undo' : 'Mark Received'}</button>
                      </form>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          <div className="ilpo-card">
            <h2>Documents</h2>
            {photo && (
              <div className="ilpo-photo-row">
                {/* eslint-disable-next-line @next/next/no-img-element -- private file; must not pass through the public image cache */}
                <div className="ilpo-avatar ilpo-avatar--lg"><img src={`/portal/file/${photo.id}/`} alt={e.student.firstName} /></div>
              </div>
            )}
            {uploads.length ? (
              <table className="ilpo-table ilpo-table--tight">
                <tbody>
                  {[...uploads].reverse().map((u) => (
                    <tr key={u.id}>
                      <td><strong>{label(u)}</strong></td>
                      <td>{isSensitiveUpload(u, trip) && !verified ? <Link href={here}>🔒 Confirm to Open</Link> : <a href={`/portal/file/${u.id}/`} target="_blank" rel="noopener noreferrer">{u.fileName}</a>}</td>
                      <td>{u.uploadedAt.slice(0, 10)}</td>
                      <td><form action={staffDeleteUpload}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="uploadId" value={u.id} /><button type="submit" className="ilpo-linkbtn">Remove</button></form></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="ilpo-muted">No files uploaded yet.</p>}
          </div>

          <form action={deleteEnrollment} className="ilpo-card ilpo-form ilpo-danger">
            <input type="hidden" name="id" value={e.id} />
            <h2>Remove Student</h2>
            <p className="ilpo-small">Permanently removes this student and their payment records from the dashboard. Type DELETE to confirm.</p>
            <input name="confirm" className="ilm-input" placeholder="DELETE" aria-label="Type DELETE to confirm" />
            <button type="submit" className="ile-btn ile-btn--ghost">Remove Student</button>
          </form>
        </div>
      </div>
    </section>
  )
}
