import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read, isActive } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { AUDIENCES, MERGE_FIELDS, describeTrigger, inAudience, render, sendDate } from '@/lib/portal/campaigns'
import { saveCampaign, deleteCampaign, campaignSendNow, campaignSendTest, toggleCampaign } from '@/lib/portal/actions'
import { testMode } from '@/lib/portal/testmode'
import StaffNav from '../../StaffNav'
import type { Campaign } from '@/lib/portal/types'

export const metadata: Metadata = { title: 'Scheduled E-mail' }

export default async function EditEmail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; sentNow?: string; failed?: string; test?: string }> }) {
  const staff = await requireStaff()
  const { id } = await params
  const q = await searchParams
  const data = await read()
  const trip = data.trips[0]
  const isNew = id === 'new'
  const found = data.campaigns?.find((c) => c.id === id)
  if (!isNew && !found) notFound()
  const c: Campaign = found ?? { id: '', name: '', enabled: false, trigger: { type: 'beforeDeparture', days: 30 }, audience: 'all', includeStudents: false, subject: '', body: 'Dear {{parent_first}},\n\n\n\nThe ILE Team', sent: {}, createdAt: '', updatedAt: '' }
  const t = c.trigger
  const matching = data.enrollments.filter((e) => inAudience(c, e, trip))
  const sample = matching[0] ?? data.enrollments.find((e) => isActive(e))
  const preview = !isNew && sample ? render(c, sample, trip, { name: sample.guardians[0]?.name ?? '', isStudent: false }, '#') : null
  const sentList = Object.entries(c.sent).map(([eid, at]) => ({ e: data.enrollments.find((x) => x.id === eid), at })).filter((x) => x.e).sort((a, b) => b.at.localeCompare(a.at))
  const willGetNow = matching.filter((e) => !c.sent[e.id]).length

  return (
    <section className="ilpo-wrap">
      <StaffNav active="emails" email={staff} />
      <div className="ilpo-top"><span><Link href="/staff/emails/">← All Scheduled E-mails</Link></span></div>
      <h1 className="ilpo-h1">{isNew ? 'New Scheduled E-mail' : c.name}</h1>
      {!isNew && <p className="ilpo-muted">{describeTrigger(c.trigger)}{c.trigger.type !== 'afterAcceptance' ? ` · ${sendDate(c, trip)}` : ''} · {c.enabled ? 'On' : 'Off'} · sent to {sentList.length} {sentList.length === 1 ? 'family' : 'families'} so far</p>}
      {q.saved && <div className="ilpo-success" role="status">Saved.{c.enabled ? '' : ' It’s switched off: Tick “Switched on” to start sending.'}</div>}
      {q.sentNow !== undefined && <div className="ilpo-success" role="status">{q.sentNow} {testMode() ? 'recorded (Test site: Not e-mailed)' : 'sent'}.{q.failed && q.failed !== '0' ? ` ${q.failed} failed.` : ''}</div>}
      {q.test && <div className="ilpo-success" role="status">{q.test === 'sent' ? `A test copy went to ${staff}.` : q.test === 'test' ? 'Test site: No e-mail was sent; see the preview below.' : 'Add an accepted student first to send a test.'}</div>}

      <div className="ilpo-grid">
        <form action={saveCampaign} className="ilpo-card ilpo-form">
          {!isNew && <input type="hidden" name="id" value={c.id} />}
          <h2>E-mail</h2>
          <label>Name (For Staff)<input name="name" className="ilm-input" required defaultValue={c.name} placeholder="e.g. Passport check" /></label>
          <label className="ilpo-consent"><input type="checkbox" name="enabled" defaultChecked={c.enabled} /> <span><strong>Switched on</strong>: Send automatically when it&apos;s due</span></label>

          <h2>When</h2>
          <div className="ilpo-form-grid">
            <label>Send
              <select name="triggerType" className="ilm-input" defaultValue={t.type}>
                <option value="beforeDeparture">Days Before Departure</option>
                <option value="afterAcceptance">Days After a Family Is Accepted</option>
                <option value="afterReturn">Days After Return</option>
                <option value="date">On a Set Date</option>
              </select>
            </label>
            <label>Number of Days (For &ldquo;days&rdquo; options)<input name="days" type="number" min={0} max={400} className="ilm-input" defaultValue={'days' in t ? t.days : 30} /></label>
            <label>Date (For &ldquo;on a set date&rdquo;)<input name="date" type="date" className="ilm-input" defaultValue={t.type === 'date' ? t.date : ''} /></label>
          </div>
          <p className="ilpo-small" style={{ margin: 0 }}>Departure is {trip.departs}, return {trip.returns} (Change on the Trip page). If the server misses a day it catches up within 3 days; older dates are never sent late.</p>

          <h2>Who</h2>
          <label>Families
            <select name="audience" className="ilm-input" defaultValue={c.audience}>
              {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </label>
          <label className="ilpo-consent"><input type="checkbox" name="includeStudents" defaultChecked={c.includeStudents} /> <span>Also send to students who have their own e-mail (Never use this for money matters)</span></label>
          <p className="ilpo-small" style={{ margin: 0 }}>Parents always get it. Only accepted families, never applicants or withdrawn. Who matches is checked on the day it sends.</p>

          <h2>Message</h2>
          <label>Subject<input name="subject" className="ilm-input" required defaultValue={c.subject} /></label>
          <label>Body<textarea name="body" className="ilm-input" rows={12} defaultValue={c.body} /></label>
          <details className="ilpo-small"><summary>Personalize with These</summary><ul className="ilpo-bullets">{MERGE_FIELDS.map(([k, v]) => <li key={k}><code>{k}</code>: {v}</li>)}</ul></details>
          <p className="ilpo-small" style={{ margin: 0 }}>Every e-mail ends with the family&apos;s own &ldquo;Open dashboard&rdquo; sign-in button.</p>
          <button type="submit" className="ile-btn ile-btn--primary">{isNew ? 'Create E-mail' : 'Save Changes'}</button>
        </form>

        <div className="ilpo-col">
          {!isNew && (
            <div className="ilpo-card">
              <h2>Actions</h2>
              <p className="ilpo-small" style={{ marginTop: 0 }}>{matching.length} {matching.length === 1 ? 'family matches' : 'families match'} right now; {willGetNow} haven&apos;t had it yet.</p>
              <div className="ilad-head-actions">
                <form action={toggleCampaign}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="back" value={`/staff/emails/${c.id}/`} /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">{c.enabled ? 'Switch Off' : 'Switch On'}</button></form>
                <form action={campaignSendTest}><input type="hidden" name="id" value={c.id} /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Send a Test to Me</button></form>
                <form action={campaignSendNow}><input type="hidden" name="id" value={c.id} /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm" disabled={!willGetNow}>Send Now to {willGetNow}</button></form>
              </div>
              <form action={deleteCampaign} style={{ marginTop: 12 }}><input type="hidden" name="id" value={c.id} /><button type="submit" className="ilpo-linkbtn">Delete This E-mail</button></form>
            </div>
          )}
          {preview && (
            <div className="ilpo-card">
              <h2>Preview</h2>
              <p className="ilpo-small" style={{ marginTop: 0 }}>As {sample!.student.firstName} {sample!.student.lastName}&apos;s family would see it. <strong>Subject:</strong> {preview.subject}</p>
              <iframe title="E-mail preview" srcDoc={preview.html} className="ilpo-email-frame" style={{ height: 620 }} sandbox="" />
            </div>
          )}
          {sentList.length > 0 && (
            <div className="ilpo-card">
              <h2>Sent To</h2>
              <ul className="ilpo-files">{sentList.map((x) => <li key={x.e!.id}><Link href={`/staff/students/${x.e!.id}/`}>{x.e!.student.firstName} {x.e!.student.lastName}</Link><span>{x.at.slice(0, 10)}</span></li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
