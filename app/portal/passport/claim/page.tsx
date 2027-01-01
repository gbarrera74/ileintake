import type { Metadata } from 'next'
import Link from 'next/link'
import { read } from '@/lib/portal/store'
import { requireFamily, isFamilyOf } from '@/lib/portal/session'
import { passportUnlocked, verifyStampToken, seasonForTrip, hasStamp } from '@/lib/portal/passport'
import { claimStamp } from '@/lib/portal/passportActions'
import { Topbar } from '../../FamilyDashboard'

export const metadata: Metadata = { title: 'Collect Your Stamp' }

// Where a scanned QR code lands. The code carries the destination (d) and a rotating token (t).
// We check the student is signed in, their passport is unlocked, and the token is live, then show a
// single button that awards the stamp. Awarding on a button press (not on page load) means a link
// scanner or a prefetch can't spend the stamp, matching how the portal's e-mailed sign-in links work.

const TONES: Record<string, string> = { forest: 'is-forest', green: 'is-green', blue: 'is-blue', sea: 'is-sea', plum: 'is-plum' }

export default async function ClaimPage({ searchParams }: { searchParams: Promise<{ d?: string; t?: string; s?: string }> }) {
  const here = (p: Record<string, string>) => `/portal/passport/claim/?${new URLSearchParams(p).toString()}`
  const { d: destId = '', t: token = '', s } = await searchParams
  const email = await requireFamily(here({ d: destId, t: token, ...(s ? { s } : {}) }))
  const data = await read()

  const mine = data.enrollments.filter((e) => isFamilyOf(email, e) && passportUnlocked(e))
  const e = (s && mine.find((x) => x.id === s)) || (mine.length === 1 ? mine[0] : undefined)
  const dest = data.destinations?.find((x) => x.id === destId)
  const season = e ? seasonForTrip(data.seasons, e.tripId) : undefined
  const live = e && season && dest && !dest.retired && verifyStampToken(season.id, dest.id, token)
  const already = e && dest && hasStamp(e, dest.id)

  const tone = TONES[dest?.tone ?? ''] ?? 'is-green'

  return (
    <section className="ilpo-wrap">
      <Topbar email={email} />
      <article className="ilpo-card ilpa-claim">
        {!e ? (
          <>
            <h1 className="ilpo-h1">Choose a passport</h1>
            <p className="ilpo-muted">Open your own student&apos;s passport first, then scan the code again.</p>
            <Link href="/portal/passport/" className="ile-btn ile-btn--primary" style={{ marginTop: 14 }}>Open the Passport</Link>
          </>
        ) : already ? (
          <>
            <div className={`ilpa-stamp ${tone}`} style={{ maxWidth: 200, margin: '0 auto' }}>
              <div className="ilpa-emblem" aria-hidden="true">{dest!.art ?? '•'}</div>
              <div className="nm">{dest!.name}</div>
            </div>
            <h1 className="ilpo-h1" style={{ marginTop: 16 }}>Already collected</h1>
            <p className="ilpo-muted">You already have the {dest!.name} stamp. Nice work!</p>
            <Link href={`/portal/passport/?s=${e.id}`} className="ile-btn ile-btn--primary" style={{ marginTop: 14 }}>Back to Passport</Link>
          </>
        ) : !live ? (
          <>
            <div className="ilpa-lock-mark" aria-hidden="true" style={{ fontSize: 44 }}>⏱️</div>
            <h1 className="ilpo-h1">That code has expired</h1>
            <p className="ilpo-muted">Codes refresh every minute for safety. Ask a chaperone to show the current QR code, then scan it again.</p>
            <Link href={`/portal/passport/?s=${e.id}`} className="ile-btn ile-btn--ghost" style={{ marginTop: 14 }}>Back to Passport</Link>
          </>
        ) : (
          <>
            <p className="ilpo-muted">You found the stamp for</p>
            <div className={`ilpa-emblem ${tone}`} style={{ margin: '12px auto', width: 110, height: 110, fontSize: 48 }} aria-hidden="true">{dest!.art ?? '•'}</div>
            <h1 className="ilpo-h1" style={{ marginTop: 0 }}>{dest!.name}</h1>
            <form action={claimStamp} style={{ marginTop: 16 }}>
              <input type="hidden" name="d" value={dest!.id} />
              <input type="hidden" name="t" value={token} />
              <input type="hidden" name="s" value={e.id} />
              <button type="submit" className="ile-btn ile-btn--primary">Add This Stamp</button>
            </form>
          </>
        )}
      </article>
    </section>
  )
}
