import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read, ageAt, statusOf } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { audit } from '@/lib/portal/audit'
import { approveApplication, declineApplication, reopenApplication } from '@/lib/portal/actions'
import { testMode } from '@/lib/portal/testmode'
import { SECTIONS } from '@/lib/forms/application'
import StaffNav from '../../StaffNav'

export const metadata: Metadata = { title: 'Application' }

export default async function ApplicationPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ approved?: string; declined?: string; welcome?: string; emailed?: string; edited?: string; added?: string }> }) {
  const staff = await requireStaff()
  const { id } = await params
  const q = await searchParams
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e || !e.application) notFound()
  await audit(staff, 'opened application', `${e.student.firstName} ${e.student.lastName}`)
  const a = e.application.answers
  const p = e.profile ?? {}
  const age = ageAt(p.birthdate, data.trips[0].departs)
  const st = statusOf(e)
  const recipients = [...e.guardians.map((g) => g.email), e.student.email].filter(Boolean).join(', ')

  return (
    <section className="ilpo-wrap">
      <StaffNav active="applications" email={staff} />
      <div className="ilpo-top"><span><Link href="/staff/applications/">← All Applications</Link></span><span className="ilpo-top-actions">{st !== 'applicant' && <Link href={`/staff/students/${e.id}/`} className="ile-btn ile-btn--ghost ile-btn--sm">Open Student Record</Link>}<Link href={`/staff/applications/${e.id}/edit/`} className="ile-btn ile-btn--primary ile-btn--sm">Edit Application</Link></span></div>
      <h1 className="ilpo-h1">{e.student.firstName} {e.student.lastName}</h1>
      <p className="ilpo-muted">{[p.grade && `Grade ${p.grade}`, age !== undefined && `Age ${age} at departure`, p.sex, p.school, [p.city, p.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')} · Applied {new Date(e.application.submittedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}{e.application.editedAt && ` · Edited by ${e.application.editedBy} on ${e.application.editedAt.slice(0, 10)}`}</p>

      {q.added && <div className="ilpo-success" role="status">Added. {e.student.firstName}&apos;s application is saved as an applicant. No e-mails were sent.</div>}
      {q.edited && <div className="ilpo-success" role="status">{q.edited === '0' ? 'Nothing was changed.' : 'Saved. The application and the student record are both updated.'}</div>}
      {q.approved && <div className="ilpo-success" role="status">Approved. {e.student.firstName}&apos;s family can now sign in. {q.welcome === 'sent' ? `The congratulations e-mail went to ${recipients}.` : q.welcome === 'test' ? 'Test site: The congratulations e-mail was not sent (Preview it from the student record).' : q.welcome === 'skipped' ? 'No e-mail was sent; send it from the student record when you’re ready.' : 'The congratulations e-mail could not be sent; try again from the student record.'}</div>}
      {q.declined && <div className="ilpo-success" role="status">Marked as not accepted. {q.emailed === 'yes' ? 'A kind note was e-mailed to the family.' : q.emailed === 'test' ? 'Test site: No e-mail was sent.' : 'No e-mail was sent.'}</div>}

      <div className="ilpo-card ilpo-decision">
        {st === 'applicant' ? (
          <>
            <h2 style={{ marginTop: 0 }}>Decision</h2>
            <div className="ilpo-decision-row">
              <form action={approveApplication} className="ilpo-decision-box is-yes">
                <input type="hidden" name="id" value={e.id} />
                <button type="submit" className="ile-btn ile-btn--primary">Approve {e.student.firstName}</button>
                <label className="ilpo-small"><input type="checkbox" name="sendWelcome" defaultChecked /> E-mail the family &ldquo;Congratulations, you&apos;ve been accepted&rdquo; with their sign-in link and next steps (To {recipients || 'no e-mail on file'})</label>
                <p className="ilpo-small" style={{ margin: 0 }}>Sets up their dashboard with everything read from this application: Name, birthdate, gender, grade, school, address, phones, both parents, and T-shirt size.</p>
              </form>
              <form action={declineApplication} className="ilpo-decision-box is-no">
                <input type="hidden" name="id" value={e.id} />
                <button type="submit" className="ile-btn ile-btn--ghost">Not Accepted</button>
                <label className="ilpo-small"><input type="checkbox" name="sendEmail" /> Send a kind &ldquo;not this year&rdquo; e-mail to the family</label>
              </form>
            </div>
            {testMode() && <p className="ilpo-small" style={{ marginBottom: 0 }}>Test site: No e-mails are sent.</p>}
          </>
        ) : (
          <div className="ilpo-status-main">
            <div>
              <h2 style={{ margin: 0 }}>{e.review?.decision === 'declined' || st === 'declined' ? <em className="ilpo-chip ilpo-chip--overdue">Not Accepted</em> : <em className="ilpo-chip ilpo-chip--paid">Approved</em>}</h2>
              {e.review && <p className="ilpo-small" style={{ margin: '6px 0 0' }}>By {e.review.by} on {e.review.at.slice(0, 10)}.</p>}
            </div>
            <form action={reopenApplication}><input type="hidden" name="id" value={e.id} /><button type="submit" className="ilpo-linkbtn">Undo Decision</button></form>
          </div>
        )}
      </div>

      {SECTIONS.map((s) => {
        const filled = s.fields.filter((f) => a[f.name])
        if (!filled.length) return null
        return (
          <article key={s.title} className="ilpo-card ilpo-appsec">
            <h2>{s.title}</h2>
            <dl className="ilpo-dl">
              {filled.map((f) => (
                <div key={f.name} className={f.type === 'textarea' ? 'is-long' : ''}>
                  <dt>{f.label}</dt>
                  <dd className="ilpo-pre">{a[f.name]}</dd>
                </div>
              ))}
            </dl>
          </article>
        )
      })}
    </section>
  )
}
