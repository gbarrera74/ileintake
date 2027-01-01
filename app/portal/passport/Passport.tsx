import Clover from '@/components/Clover'
import { parts } from '@/lib/program'
import type { Destination, Enrollment, Season } from '@/lib/portal/types'

// The passport itself: the cover, the stamps (collected and still-to-discover), and the
// final ILE Graduate stamp. Shown to the student's family at /portal/passport/ and, read-only,
// to staff at /staff/passport/student/<id>/. Presentational only; all access checks happen in
// the pages that render it.

const TONES: Record<string, string> = { forest: 'is-forest', green: 'is-green', blue: 'is-blue', sea: 'is-sea', plum: 'is-plum' }
const toneClass = (d: Destination) => TONES[d.tone ?? ''] ?? 'is-green'
const shortDate = (iso: string) => { const p = parts(iso.slice(0, 10)); return `${p.month.slice(0, 3)} ${p.day}` }

/** A stable, friendly passport number shown on the cover, e.g. ILE-2027-3F9A. */
export const passportNumber = (e: Enrollment, year: number) => `ILE-${year}-${e.id.slice(-4).toUpperCase()}`

export default function Passport({ enrollment: e, season, dests, portraitSrc, newDestId }: {
  enrollment: Enrollment
  season: Season
  dests: Destination[]
  /** URL of the student's portrait, if one is on file. Served privately; never a public URL. */
  portraitSrc?: string
  /** A destination id just collected, to animate its stamp. */
  newDestId?: string
}) {
  const earned = new Map((e.passport?.stamps ?? []).map((s) => [s.destinationId, s]))
  const collectable = dests.filter((d) => d.category !== 'finale')
  const finale = dests.find((d) => d.category === 'finale')
  const got = collectable.filter((d) => earned.has(d.id))
  const remaining = collectable.filter((d) => !earned.has(d.id))
  const name = e.student.firstName
  const grad = e.passport?.graduate

  const Stamp = ({ d }: { d: Destination }) => {
    const s = earned.get(d.id)
    if (!s) return (
      <div className={`ilpa-stamp is-locked ${toneClass(d)}`}>
        <div className="ilpa-emblem" aria-hidden="true">{d.art ?? '•'}</div>
        <div className="nm">{d.name}</div>
        <div className="dt">Not Yet Collected</div>
      </div>
    )
    return (
      <div className={`ilpa-stamp ${toneClass(d)}${d.id === newDestId ? ' is-new' : ''}`}>
        {d.id === newDestId && <span className="ilpa-newtag">New</span>}
        <div className="ilpa-emblem" aria-hidden="true">{d.art ?? '•'}</div>
        <div className="nm">{d.name}</div>
        <div className="dt">{s.how === 'scan' ? 'Scanned' : 'Awarded'} {shortDate(s.at)}</div>
      </div>
    )
  }

  return (
    <>
      <div className="ilpa-cover">
        <div className="ilpa-cover-kicker"><Clover size={16} /> Irish Life Experience</div>
        <h1>Adventure <em>Passport</em></h1>
        <div className="ilpa-cover-org">{season.name.replace(/ Adventure Passport$/, '')}</div>
        <div className="ilpa-holder">
          <div className="ilpa-holder-avatar">
            {portraitSrc
              // eslint-disable-next-line @next/next/no-img-element -- private file; must not pass through the public image cache
              ? <img src={portraitSrc} alt={name} />
              : <span aria-hidden="true">{name.slice(0, 1)}</span>}
          </div>
          <div className="ilpa-holder-meta">
            <div className="nm">{e.student.firstName} {e.student.lastName}</div>
            <div className="sub">Program Year {season.year}</div>
            <div className="pid">NO. {passportNumber(e, season.year)}</div>
          </div>
        </div>
      </div>

      <div className="ilpa-label">Stamps Collected <span className="ilpa-count">{got.length}/{collectable.length}</span></div>
      {got.length ? (
        <div className="ilpa-stamps">{got.map((d) => <Stamp key={d.id} d={d} />)}</div>
      ) : (
        <p className="ilpo-muted" style={{ margin: '0 2px 8px' }}>No stamps yet. Scan a chaperone&apos;s QR code at your first stop to collect one.</p>
      )}

      {remaining.length > 0 && (
        <>
          <div className="ilpa-label">Still to Discover</div>
          <div className="ilpa-stamps">{remaining.map((d) => <Stamp key={d.id} d={d} />)}</div>
        </>
      )}

      {finale && (
        <>
          <div className="ilpa-label">The Final Stamp</div>
          <div className={`ilpa-grad${grad?.awarded ? '' : ' is-locked'}`}>
            <span className="ilpa-grad-tag">Honor</span>
            <div className="ilpa-grad-emblem" aria-hidden="true">{finale.art ?? '🎓'}</div>
            <div className="nm">{finale.name}</div>
            <p className="ilpa-grad-note">
              {grad?.awarded
                ? `Awarded ${shortDate(grad.awardedAt ?? '')}. Congratulations, ${name}!`
                : 'Earned at the end of the program, for conduct, engagement, and attendance.'}
            </p>
          </div>
        </>
      )}
    </>
  )
}
