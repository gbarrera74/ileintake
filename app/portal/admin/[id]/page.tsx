import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read, paidTotal, balance, money, scheduleStatus } from '@/lib/portal/store'
import { requireAdmin } from '@/lib/portal/session'
import { audit } from '@/lib/portal/audit'
import AdminNav from '../AdminNav'
import { saveEnrollment, addPayment, deletePayment, deleteEnrollment, deleteUpload } from '@/lib/portal/actions'

export const metadata: Metadata = { title: 'Manage student' }

const dollars = (c: number) => (c / 100).toFixed(2)

export default async function ManageEnrollment({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const staff = await requireAdmin()
  const { id } = await params
  const { saved } = await searchParams
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e) notFound()
  await audit(staff, 'opened student record', `${e.student.firstName} ${e.student.lastName}`)
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  const uploads = e.uploads ?? []
  const photo = uploads.filter((u) => u.kind === 'photo').at(-1)
  const m = e.medical
  const KIND: Record<string, string> = { passport: 'Passport', photo: 'Photo', insurance: 'Insurance', other: 'Other' }
  const label = (u: (typeof uploads)[number]) => u.kind === 'form' ? trip.forms.find((f) => f.id === u.formId)?.title ?? 'Form (removed)' : KIND[u.kind]
  const g = [e.guardians[0] ?? { name: '', email: '' }, e.guardians[1] ?? { name: '', email: '' }]
  const sched = scheduleStatus(e)

  return (
    <section className="ilpo-wrap">
      <AdminNav active="students" email={staff} />
      <div className="ilpo-top">
        <span><Link href="/portal/admin/">← All students</Link></span>
        <Link href={`/portal/?s=${e.id}`} className="ile-btn ile-btn--ghost ile-btn--sm">View as family</Link>
      </div>
      <h1 className="ilpo-h1">{e.student.firstName} {e.student.lastName}</h1>
      {saved && <div className="ilpo-success">Saved — the family dashboard is updated.</div>}

      <div className="ilpo-grid ilpo-grid--2">
        <form action={saveEnrollment} className="ilpo-card ilpo-form">
          <input type="hidden" name="id" value={e.id} />
          <h2>Details</h2>
          <div className="ilpo-form-grid">
            <label>First name<input name="firstName" className="ilm-input" defaultValue={e.student.firstName} required /></label>
            <label>Last name<input name="lastName" className="ilm-input" defaultValue={e.student.lastName} required /></label>
            <label className="ilpo-span2">Student email (lets the student sign in; they won&apos;t see payments)<input name="studentEmail" type="email" className="ilm-input" defaultValue={e.student.email ?? ''} /></label>
            <label>Guardian 1 name<input name="g1Name" className="ilm-input" defaultValue={g[0].name} /></label>
            <label>Guardian 1 email<input name="g1Email" type="email" className="ilm-input" defaultValue={g[0].email} /></label>
            <label>Guardian 2 name<input name="g2Name" className="ilm-input" defaultValue={g[1].name} /></label>
            <label>Guardian 2 email<input name="g2Email" type="email" className="ilm-input" defaultValue={g[1].email} /></label>
            <label className="ilpo-span2">Connecting flight (blank if starting at Logan)<input name="connectingFrom" className="ilm-input" defaultValue={e.connectingFrom ?? ''} placeholder="e.g. Chicago O'Hare → Boston, AA 1234, lands 2:10 PM" /></label>
            <label className="ilpo-span2">Personal note shown to the family<textarea name="roommateNotes" className="ilm-input" rows={2} defaultValue={e.roommateNotes ?? ''} /></label>
          </div>

          <h2>Price &amp; schedule</h2>
          <label>Program price ($)<input name="price" className="ilm-input" defaultValue={dollars(e.price)} inputMode="decimal" /></label>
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
          <button type="submit" className="ile-btn ile-btn--primary">Save changes</button>
        </form>

        <div>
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
                      <td>{p.date}</td><td>{p.method}{p.note ? ` · ${p.note}` : ''}</td><td>{money(p.amount)}</td>
                      <td>
                        {!p.stripeSessionId && (
                          <form action={deletePayment}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="paymentId" value={p.id} /><button className="ilpo-linkbtn" type="submit">Remove</button></form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <form action={addPayment} className="ilpo-card ilpo-form">
            <input type="hidden" name="id" value={e.id} />
            <h2>Record a payment</h2>
            <div className="ilpo-form-grid">
              <label>Amount ($)<input name="amount" className="ilm-input" inputMode="decimal" required /></label>
              <label>Date received<input name="date" type="date" className="ilm-input" /></label>
              <label>Method
                <select name="method" className="ilm-input" defaultValue="check">
                  <option value="check">Check</option><option value="transfer">Bank transfer</option><option value="card">Card (by phone)</option><option value="other">Other</option>
                </select>
              </label>
              <label>Note (e.g. check #)<input name="note" className="ilm-input" /></label>
            </div>
            <button type="submit" className="ile-btn ile-btn--primary">Add payment</button>
          </form>

          <div className="ilpo-card">
            <h2>Medical &amp; emergency</h2>
            {m ? (
              <dl className="ilpo-dl">
                <dt>Allergies</dt><dd>{m.allergies || '—'}</dd>
                <dt>Medications</dt><dd className="ilpo-pre">{m.medications || '—'}</dd>
                <dt>Conditions</dt><dd>{m.conditions || '—'}</dd>
                <dt>Dietary</dt><dd>{m.dietary || '—'}</dd>
                <dt>Doctor</dt><dd>{[m.doctorName, m.doctorPhone].filter(Boolean).join(' · ') || '—'}</dd>
                <dt>Insurance</dt><dd>{[m.insuranceProvider, m.insurancePolicy].filter(Boolean).join(' · ') || '—'}</dd>
                <dt>Emergency contacts</dt><dd>{m.emergency.map((c) => `${c.name}${c.relation ? ` (${c.relation})` : ''} ${c.phone}`).join(' · ') || '—'}</dd>
                <dt>Passport</dt><dd>{m.passportName || '—'}{m.passportExpiry ? ` · expires ${m.passportExpiry}` : ''}</dd>
                <dt>Treatment consent</dt><dd>{m.consentTreatment ? 'Given' : 'Not given'}</dd>
                {m.otherNotes && <><dt>Other</dt><dd>{m.otherNotes}</dd></>}
              </dl>
            ) : <p className="ilpo-muted">The family hasn&apos;t filled this in yet.</p>}
            {m && <p className="ilpo-small">Updated {m.updatedAt.slice(0, 10)} by {m.updatedBy}</p>}
          </div>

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
                      <td><a href={`/portal/file/${u.id}/`} target="_blank" rel="noopener noreferrer">{u.fileName}</a></td>
                      <td>{u.uploadedAt.slice(0, 10)}</td>
                      <td><form action={deleteUpload}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="uploadId" value={u.id} /><input type="hidden" name="back" value="admin" /><button type="submit" className="ilpo-linkbtn">Remove</button></form></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="ilpo-muted">No files uploaded yet.</p>}
          </div>

          <form action={deleteEnrollment} className="ilpo-card ilpo-form ilpo-danger">
            <input type="hidden" name="id" value={e.id} />
            <h2>Remove student</h2>
            <p className="ilpo-small">Permanently removes this student and their payment records from the dashboard. Type DELETE to confirm.</p>
            <input name="confirm" className="ilm-input" placeholder="DELETE" aria-label="Type DELETE to confirm" />
            <button type="submit" className="ile-btn ile-btn--ghost">Remove student</button>
          </form>
        </div>
      </div>
    </section>
  )
}
