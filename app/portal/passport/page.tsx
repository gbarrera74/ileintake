import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { read } from '@/lib/portal/store'
import { requireFamily, isFamilyOf } from '@/lib/portal/session'
import { passportUnlocked, seasonForTrip, seasonDestinations } from '@/lib/portal/passport'
import { audit } from '@/lib/portal/audit'
import { Topbar } from '../FamilyDashboard'
import Passport from './Passport'

export const metadata: Metadata = { title: 'Adventure Passport' }

// The student's Adventure Passport. Private: served only to the student's own family, and only
// once ILE Staff have unlocked this student's passport (on arrival in Ireland). The unlock check
// is server-side here, not just in the UI, so a locked passport reveals nothing.

const SCAN_MESSAGE: Record<string, string> = {
  choose: 'Open your own student\u2019s passport first, then scan the code again.',
  invalid: 'That code was not recognized. Ask a chaperone to show the QR code again.',
  expired: 'That code has expired. Codes refresh every minute, so ask a chaperone to show a fresh one.',
}

export default async function PassportPage({ searchParams }: { searchParams: Promise<{ s?: string; new?: string; scan?: string }> }) {
  const email = await requireFamily('/portal/passport/')
  const { s, new: newId, scan } = await searchParams
  const data = await read()
  const mine = data.enrollments.filter((e) => isFamilyOf(email, e))
  const e = mine.find((x) => x.id === s) ?? mine[0]
  if (!e) redirect('/portal/')

  const season = seasonForTrip(data.seasons, e.tripId)
  const dests = seasonDestinations(season, data.destinations ?? [])
  const unlocked = passportUnlocked(e)
  await audit(email, unlocked ? 'opened passport' : 'opened passport (locked)', `${e.student.firstName} ${e.student.lastName}`)

  return (
    <section className="ilpo-wrap">
      <Topbar email={email} />
      {mine.length > 1 && (
        <nav className="ilb-chips ilpo-switch" aria-label="Choose a student">
          {mine.map((x) => (
            <Link key={x.id} href={`/portal/passport/?s=${x.id}`} className={`ilb-chip${x.id === e.id ? ' is-active' : ''}`}>
              {x.student.firstName} {x.student.lastName}
            </Link>
          ))}
        </nav>
      )}
      <div className="ilpo-top" style={{ marginTop: 4 }}>
        <span><Link href={`/portal/?s=${e.id}`}>&larr; Dashboard</Link></span>
      </div>

      {!unlocked || !season ? (
        <article className="ilpo-card ilpa-locked-card">
          <div className="ilpa-lock-mark" aria-hidden="true">🔒</div>
          <h1>{e.student.firstName}&apos;s Adventure Passport</h1>
          <p>The passport opens when {e.student.firstName} arrives in Ireland. The ILE Team unlocks it at check-in, and then every destination appears, ready for stamps.</p>
          <p className="ilpo-small">You can add the ILE Portal to your phone&apos;s Home Screen now, so the passport is one tap away on the trip.</p>
        </article>
      ) : (
        <>
          {scan && SCAN_MESSAGE[scan] && <div className="ilpo-alert" role="status">{SCAN_MESSAGE[scan]}</div>}
          {newId && dests.some((d) => d.id === newId) && <div className="ilpo-success" role="status">Stamp collected. It is in your passport below.</div>}

          <article className="ilpo-card">
            <Passport
              enrollment={e}
              season={season!}
              dests={dests}
              portraitSrc={(() => { const p = (e.uploads ?? []).filter((u) => u.kind === 'photo').at(-1); return p ? `/portal/file/${p.id}/` : undefined })()}
              newDestId={newId}
            />
            <div className="ilpa-chip-row" style={{ marginTop: 22 }}>
              <Link href={`/portal/passport/scan/?s=${e.id}`} className="ile-btn ile-btn--primary">Scan a Stamp</Link>
            </div>
          </article>
        </>
      )}
    </section>
  )
}
