import type { Metadata } from 'next'
import Link from 'next/link'
import { read } from '@/lib/portal/store'
import { requireAdmin } from '@/lib/portal/session'
import { saveTrip } from '@/lib/portal/actions'

export const metadata: Metadata = { title: 'Edit trip' }

export default async function EditTrip({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireAdmin()
  const { saved } = await searchParams
  const t = (await read()).trips[0]
  const itinerary = t.itinerary.map((d) => [d.date, d.base, d.title, d.details ?? ''].join(' | ')).join('\n')
  const contacts = t.contacts.map((c) => [c.name, c.role, c.phone ?? '', c.email ?? ''].join(' | ')).join('\n')
  const dates = t.importantDates.map((d) => `${d.date} | ${d.label}`).join('\n')

  return (
    <section className="ilpo-wrap">
      <div className="ilpo-top"><span><Link href="/portal/admin/">← All students</Link></span></div>
      <h1 className="ilpo-h1">Trip details</h1>
      <p className="ilpo-muted">Everything here appears on every family&apos;s dashboard for this trip.</p>
      {saved && <div className="ilpo-success">Saved — every family dashboard is updated.</div>}

      <form action={saveTrip} className="ilpo-card ilpo-form">
        <div className="ilpo-form-grid">
          <label className="ilpo-span2">Trip name<input name="name" className="ilm-input" defaultValue={t.name} /></label>
          <label>Departs<input name="departs" type="date" className="ilm-input" defaultValue={t.departs} /></label>
          <label>Returns<input name="returns" type="date" className="ilm-input" defaultValue={t.returns} /></label>
          <label className="ilpo-span2">Announcement banner (shown at the top of every dashboard; leave blank for none)<textarea name="announcements" className="ilm-input" rows={2} defaultValue={t.announcements} /></label>
          <label className="ilpo-span2">Outbound flight<textarea name="outboundFlight" className="ilm-input" rows={2} defaultValue={t.outboundFlight} /></label>
          <label className="ilpo-span2">Return flight<textarea name="returnFlight" className="ilm-input" rows={2} defaultValue={t.returnFlight} /></label>
        </div>

        <h2>Itinerary</h2>
        <p className="ilpo-small">One line per entry: <code>date | home base | title | details</code> — e.g. <code>2027-06-30 | Waterford | Waterford Crystal | Morning class, then a factory tour.</code></p>
        <textarea name="itinerary" className="ilm-input ilpo-mono" rows={16} defaultValue={itinerary} />

        <h2>Packing list</h2>
        <p className="ilpo-small">One item per line.</p>
        <textarea name="packing" className="ilm-input ilpo-mono" rows={8} defaultValue={t.packing.join('\n')} />

        <h2>Important dates</h2>
        <p className="ilpo-small">One per line: <code>date | label</code></p>
        <textarea name="importantDates" className="ilm-input ilpo-mono" rows={7} defaultValue={dates} />

        <h2>Contacts</h2>
        <p className="ilpo-small">One per line: <code>name | role | phone | email</code></p>
        <textarea name="contacts" className="ilm-input ilpo-mono" rows={4} defaultValue={contacts} />

        <button type="submit" className="ile-btn ile-btn--primary">Save trip</button>
      </form>
    </section>
  )
}
