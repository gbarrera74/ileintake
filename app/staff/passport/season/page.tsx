import type { Metadata } from 'next'
import Link from 'next/link'
import { read } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { seasonForTrip, seasonDestinations } from '@/lib/portal/passport'
import {
  saveSeason, addDestination, saveDestination, retireDestination, toggleSeasonDestination, reorderSeasonDestination,
} from '@/lib/portal/passportActions'
import StaffNav from '../../StaffNav'

export const metadata: Metadata = { title: 'Destinations and Season' }

// Set up the season's destinations and stamp art once, reused every summer. Staff add, edit,
// reorder, retire, or swap stamps here. Destination stamps are scanned on-site (a QR code);
// workshop and class stamps are awarded by hand; the finale is the ILE Graduate stamp.

const CATS: { value: string; label: string }[] = [
  { value: 'destination', label: 'Destination (QR-Scanned)' },
  { value: 'workshop', label: 'Workshop (Staff-Awarded)' },
  { value: 'class', label: 'Class (Staff-Awarded)' },
]
const TONES = ['forest', 'green', 'blue', 'sea', 'plum']

export default async function SeasonSetup({ searchParams }: { searchParams: Promise<{ saved?: string; added?: string; err?: string }> }) {
  const staff = await requireStaff()
  const { saved, added, err } = await searchParams
  const data = await read()
  const trip = data.trips[0]
  const season = seasonForTrip(data.seasons, trip?.id)
  const catalog = data.destinations ?? []
  const inSeason = season ? seasonDestinations(season, catalog).filter((d) => d.category !== 'finale') : []
  const inSeasonIds = new Set((season?.destinationIds ?? []))
  const finale = catalog.find((d) => d.category === 'finale')
  const out = catalog.filter((d) => d.category !== 'finale' && (!inSeasonIds.has(d.id) || d.retired))

  return (
    <section className="ilpo-wrap ilpo-wrap--wide">
      <StaffNav active="passport" email={staff} />
      <div className="ilpo-top"><span><Link href="/staff/passport/">&larr; Progress Roster</Link></span></div>
      <h1 className="ilpo-h1">Destinations and Season</h1>
      {saved && <div className="ilpo-success" role="status">Saved.</div>}
      {added && <div className="ilpo-success" role="status">Added to the catalog.</div>}
      {err === 'name' && <div className="ilpo-alert" role="status">Please enter a name.</div>}

      {season && (
        <article className="ilpo-card">
          <h2 className="ilpo-h" style={{ marginTop: 0 }}>Season</h2>
          <form action={saveSeason} className="ilpo-form-grid">
            <input type="hidden" name="seasonId" value={season.id} />
            <label>Passport Name<input name="name" className="ilm-input" defaultValue={season.name} /></label>
            <label>Year<input name="year" type="number" className="ilm-input" defaultValue={season.year} /></label>
            <div><button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Save Season</button></div>
          </form>
        </article>
      )}

      {season && (
        <article className="ilpo-card">
          <h2 className="ilpo-h" style={{ marginTop: 0 }}>Stamps in This Passport <span className="ilpo-count-small">{inSeason.length}</span></h2>
          <p className="ilpo-small">The order students see them in. Destination stamps have a QR code to show on-site; workshop and class stamps are awarded by hand.</p>
          <div className="ilpa-roster">
            {inSeason.map((d, i) => (
              <div className={`ilpa-dest${d.retired ? ' is-retired' : ''}`} key={d.id}>
                <span className={`ilpa-dest-emblem is-${d.tone ?? 'green'}`} aria-hidden="true">{d.art ?? '•'}</span>
                <span className="ilpa-dest-main"><b>{d.name}</b><span className="ilpa-cat">{d.category}</span>{d.blurb ? <span> · {d.blurb}</span> : null}</span>
                <span className="ilpa-dest-actions">
                  {d.category === 'destination' && <Link href={`/staff/passport/qr/${d.id}/`} className="ile-btn ile-btn--ghost ile-btn--sm">Show QR</Link>}
                  <form action={reorderSeasonDestination}><input type="hidden" name="seasonId" value={season.id} /><input type="hidden" name="destId" value={d.id} /><input type="hidden" name="dir" value="up" /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm" disabled={i === 0} aria-label="Move up">↑</button></form>
                  <form action={reorderSeasonDestination}><input type="hidden" name="seasonId" value={season.id} /><input type="hidden" name="destId" value={d.id} /><input type="hidden" name="dir" value="down" /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm" disabled={i === inSeason.length - 1} aria-label="Move down">↓</button></form>
                  <form action={toggleSeasonDestination}><input type="hidden" name="seasonId" value={season.id} /><input type="hidden" name="destId" value={d.id} /><input type="hidden" name="include" value="0" /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Remove</button></form>
                </span>
              </div>
            ))}
          </div>
          {finale && (
            <div className="ilpa-dest" style={{ marginTop: 6 }}>
              <span className="ilpa-dest-emblem is-forest" aria-hidden="true">{finale.art ?? '🎓'}</span>
              <span className="ilpa-dest-main"><b>{finale.name}</b><span className="ilpa-cat">Finale</span><span> · Awarded on the three marks, per student.</span></span>
            </div>
          )}
        </article>
      )}

      {out.length > 0 && season && (
        <article className="ilpo-card">
          <h2 className="ilpo-h" style={{ marginTop: 0 }}>Not in This Passport</h2>
          <div className="ilpa-roster">
            {out.map((d) => (
              <div className={`ilpa-dest${d.retired ? ' is-retired' : ''}`} key={d.id}>
                <span className={`ilpa-dest-emblem is-${d.tone ?? 'green'}`} aria-hidden="true">{d.art ?? '•'}</span>
                <span className="ilpa-dest-main"><b>{d.name}</b><span className="ilpa-cat">{d.category}{d.retired ? ' · retired' : ''}</span></span>
                <span className="ilpa-dest-actions">
                  {!d.retired && <form action={toggleSeasonDestination}><input type="hidden" name="seasonId" value={season.id} /><input type="hidden" name="destId" value={d.id} /><input type="hidden" name="include" value="1" /><button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Add to Passport</button></form>}
                  <form action={retireDestination}><input type="hidden" name="destId" value={d.id} /><input type="hidden" name="retire" value={d.retired ? '0' : '1'} /><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">{d.retired ? 'Restore' : 'Retire'}</button></form>
                </span>
              </div>
            ))}
          </div>
        </article>
      )}

      <article className="ilpo-card">
        <h2 className="ilpo-h" style={{ marginTop: 0 }}>Edit Stamp Art</h2>
        <p className="ilpo-small">Swap the placeholder art (an emoji or a letter), color, or wording on any stamp.</p>
        {catalog.map((d) => (
          <details className="ilpo-history" key={d.id}>
            <summary>{d.art ?? '•'} {d.name}</summary>
            <form action={saveDestination} className="ilpo-form-grid ilpo-form-grid--tight" style={{ marginTop: 10 }}>
              <input type="hidden" name="destId" value={d.id} />
              <label>Name<input name="name" className="ilm-input" defaultValue={d.name} /></label>
              <label>Art<input name="art" className="ilm-input" defaultValue={d.art ?? ''} maxLength={4} /></label>
              <label>Color
                <select name="tone" className="ilm-input" defaultValue={d.tone ?? 'green'}>{TONES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
              </label>
              <label style={{ gridColumn: '1 / -1' }}>Description<input name="blurb" className="ilm-input" defaultValue={d.blurb ?? ''} /></label>
              <div><button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Save</button></div>
            </form>
          </details>
        ))}
      </article>

      <article className="ilpo-card">
        <h2 className="ilpo-h" style={{ marginTop: 0 }}>Add a Destination or Activity</h2>
        <form action={addDestination} className="ilpo-form-grid">
          {season && <input type="hidden" name="seasonId" value={season.id} />}
          <label>Name<input name="name" className="ilm-input" placeholder="e.g. Kilkenny Castle" required /></label>
          <label>Kind
            <select name="category" className="ilm-input" defaultValue="destination">{CATS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>
          </label>
          <label>Art<input name="art" className="ilm-input" placeholder="🏰" maxLength={4} /></label>
          <label>Color
            <select name="tone" className="ilm-input" defaultValue="green">{TONES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
          </label>
          <label style={{ gridColumn: '1 / -1' }}>Description (Optional)<input name="blurb" className="ilm-input" /></label>
          <div><button type="submit" className="ile-btn ile-btn--primary ile-btn--sm">Add Stamp</button></div>
        </form>
      </article>
    </section>
  )
}
