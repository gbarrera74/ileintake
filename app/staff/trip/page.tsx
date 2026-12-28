import type { Metadata } from 'next'
import Link from 'next/link'
import { read, DEFAULT_CHECKLIST, FORM_CHECKLIST_KEYS, DEFAULT_OFFICE_ADDRESS } from '@/lib/portal/store'

const CHECK_LABEL: Record<string, string> = Object.fromEntries(DEFAULT_CHECKLIST.map((c) => [c.key, c.label]))
import { requireStaff } from '@/lib/portal/session'
import { ONLINE_FORMS } from '@/lib/portal/online'
import { saveTrip, deleteForm } from '@/lib/portal/actions'
import { reminderSettings } from '@/lib/portal/reminders'
import StaffNav from '../StaffNav'

export const metadata: Metadata = { title: 'Edit Trip' }

export default async function EditTrip({ searchParams }: { searchParams: Promise<{ saved?: string; formOk?: string; formErr?: string }> }) {
  const email = await requireStaff()
  const { saved, formOk, formErr } = await searchParams
  const t = (await read()).trips[0]
  const itinerary = t.itinerary.map((d) => [d.date, d.base, d.title, d.details ?? ''].join(' | ')).join('\n')
  const contacts = t.contacts.map((c) => [c.name, c.role, c.phone ?? '', c.email ?? ''].join(' | ')).join('\n')
  const dates = t.importantDates.map((d) => `${d.date} | ${d.label}`).join('\n')
  const souvenirs = (t.souvenirs ?? []).map((s) => s.group ? `# ${s.group}` : `${s.name ?? ''}${s.price ? ` | ${s.price}` : ''}`).join('\n')

  return (
    <section className="ilpo-wrap">
      <StaffNav active="trip" email={email} />
      <h1 className="ilpo-h1">Trip Details</h1>
      <p className="ilpo-muted">Everything here appears on every family&apos;s dashboard for this trip.</p>
      {saved && <div className="ilpo-success">Saved. Every family dashboard is updated.</div>}

      <section className="ilpo-card" id="online-forms">
        <h2>Online Forms</h2>
        <p className="ilpo-small" style={{ marginTop: 0 }}>Families fill these in and sign them in the portal after they log in, under <strong>Forms and Documents</strong>. Nothing to upload: They&apos;re built in. Each family&apos;s answers are on their student page under <strong>Online Forms</strong> and <strong>Medical</strong>. The old links in the acceptance e-mail open these too.</p>
        <table className="ilpo-table ilpo-table--tight">
          <tbody>
            {[...ONLINE_FORMS.map((f) => ({ id: f.id, title: f.title, short: f.short, required: f.required, href: `/portal/forms/${f.id}/?preview=1` })),
              { id: 'medical', title: 'Medical Form', short: 'Emergency contacts, health history, insurance, and medications. A parent signs it.', required: true, href: '/portal/medical/?preview=1' }].map((f) => (
              <tr key={f.id}>
                <td><strong>{f.title}</strong><br /><span className="ilpo-small">{f.short}</span></td>
                <td>{f.required ? 'Required' : 'Optional'}</td>
                <td><Link href={f.href} className="ile-btn ile-btn--ghost ile-btn--sm">See It as Families Do</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="ilpo-card ilpo-form" id="forms">
        <h2>Blank ILE Forms</h2>
        <p className="ilpo-small" style={{ marginTop: 0 }}>Families download these from their dashboard (And get them attached to their welcome e-mail). Most are filled in and uploaded back; forms we need the <em>original</em> of, like the notarized permission to travel, are mailed to the office instead and you tick them off when they arrive. When a form comes back, the checklist item you link it to (E.g. &ldquo;Physician&apos;s forms received&rdquo;) ticks itself.</p>
        {formOk && <div className="ilpo-success">Form added. Families can download it now.</div>}
        {formErr && <div className="ilpo-alert">{formErr}</div>}
        {t.forms.length > 0 && (
          <table className="ilpo-table ilpo-table--tight">
            <tbody>
              {t.forms.map((f) => (
                <tr key={f.id}>
                  <td><strong>{f.title}</strong>{f.description ? <><br /><span className="ilpo-small">{f.description}</span></> : null}</td>
                  <td>{f.required ? 'Required' : 'Optional'}<br /><span className="ilpo-small">{f.returnBy === 'mail' ? `Mail Original${f.notarize ? ', Notarized' : ''}` : 'Upload'}{f.checklistKey ? ` · ticks “${CHECK_LABEL[f.checklistKey] ?? f.checklistKey}”` : ''}</span></td>
                  <td><a href={`/portal/form/${f.id}/`}>{f.fileName}</a></td>
                  <td><form action={deleteForm}><input type="hidden" name="formId" value={f.id} /><button type="submit" className="ilpo-linkbtn">Remove</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <form action="/staff/form-upload/" method="post" encType="multipart/form-data" className="ilpo-form">
          <div className="ilpo-form-grid">
            <label>Form Title<input name="title" className="ilm-input" required placeholder="e.g. Medical Consent and Release" /></label>
            <label>Blank Form (PDF)<input name="file" type="file" required accept="application/pdf,image/jpeg,image/png" /></label>
            <label className="ilpo-span2">Short Instructions (Optional)<input name="description" className="ilm-input" placeholder="e.g. To be completed and signed by your child's doctor" /></label>
            <label className="ilpo-span2">How Families Return It
              <select name="returnBy" className="ilm-input" defaultValue="upload">
                <option value="upload">Fill in and upload to the dashboard</option>
                <option value="mail-notarized">Sign in front of a notary and mail us the original</option>
                <option value="mail">Sign and mail us the original (No notary)</option>
              </select>
            </label>
            <label className="ilpo-span2">When it&apos;s back, tick this checklist item
              <select name="checklistKey" className="ilm-input" defaultValue="">
                <option value="">None</option>
                {FORM_CHECKLIST_KEYS.map((k) => <option key={k} value={k}>{CHECK_LABEL[k]}</option>)}
              </select>
            </label>
          </div>
          <label className="ilpo-consent"><input type="checkbox" name="required" defaultChecked /> <span>Required for every student</span></label>
          <button type="submit" className="ile-btn ile-btn--primary">Add Form</button>
        </form>
      </section>

      <form action={saveTrip} className="ilpo-card ilpo-form">
        <div className="ilpo-form-grid">
          <label className="ilpo-span2">Trip Name<input name="name" className="ilm-input" defaultValue={t.name} /></label>
          <label>Departs<input name="departs" type="date" className="ilm-input" defaultValue={t.departs} /></label>
          <label>Returns<input name="returns" type="date" className="ilm-input" defaultValue={t.returns} /></label>
          <fieldset className="ilpo-span2 ilpo-reminders" id="reminders">
            <legend>Payment Reminder E-mails</legend>
            <label className="ilpo-consent"><input type="checkbox" name="remindersEnabled" defaultChecked={reminderSettings(t).enabled} /> <span>E-mail parents before each payment is due (Skipped if it&apos;s already paid)</span></label>
            <label>Days Before the Due Date (Comma-separated)<input name="reminderDays" className="ilm-input" defaultValue={reminderSettings(t).daysBefore.join(', ')} placeholder="10, 7, 3" /></label>
            <p className="ilpo-small" style={{ margin: 0 }}>&ldquo;10, 7, 3&rdquo; = one 10 days before, one a week before, and one 3 days before. <Link href="/staff/reminders/">See Upcoming and Sent Reminders</Link>.</p>
          </fieldset>
          <label className="ilpo-span2">Office Mailing Address (For checks and original forms; shown on dashboards and in the welcome e-mail. Blank uses the ILE office address.)<textarea name="mailingAddress" className="ilm-input" rows={3} defaultValue={t.mailingAddress ?? ''} placeholder={DEFAULT_OFFICE_ADDRESS} /></label>
          <label className="ilpo-span2">Announcement Banner (Shown at the top of every dashboard; leave blank for none)<textarea name="announcements" className="ilm-input" rows={2} defaultValue={t.announcements} /></label>
          <label className="ilpo-span2">Outbound Flight<textarea name="outboundFlight" className="ilm-input" rows={2} defaultValue={t.outboundFlight} /></label>
          <label className="ilpo-span2">Return Flight<textarea name="returnFlight" className="ilm-input" rows={2} defaultValue={t.returnFlight} /></label>
        </div>

        <h2>Itinerary</h2>
        <p className="ilpo-small">One line per entry: <code>date | home base | title | details</code>. E.g. <code>2027-06-30 | Waterford | Waterford Crystal | Morning class, then a factory tour.</code></p>
        <textarea name="itinerary" className="ilm-input ilpo-mono" rows={16} defaultValue={itinerary} />

        <h2>Packing List</h2>
        <p className="ilpo-small">One item per line.</p>
        <textarea name="packing" className="ilm-input ilpo-mono" rows={8} defaultValue={t.packing.join('\n')} />

        <h2>Souvenir Guide</h2>
        <p className="ilpo-small">Shown to families on their dashboard. One per line: Start a category with <code>#</code>, then list items as <code>name | price</code>. E.g. <code># Jewelry</code>, then <code>Claddagh Ring (Sterling Silver) | €30-60</code>.</p>
        <textarea name="souvenirs" className="ilm-input ilpo-mono" rows={16} defaultValue={souvenirs} />

        <h2>Important Dates</h2>
        <p className="ilpo-small">One per line: <code>date | label</code></p>
        <textarea name="importantDates" className="ilm-input ilpo-mono" rows={7} defaultValue={dates} />

        <h2>Contacts</h2>
        <p className="ilpo-small">One per line: <code>name | role | phone | e-mail</code></p>
        <textarea name="contacts" className="ilm-input ilpo-mono" rows={4} defaultValue={contacts} />

        <button type="submit" className="ile-btn ile-btn--primary">Save Trip</button>
      </form>
    </section>
  )
}
