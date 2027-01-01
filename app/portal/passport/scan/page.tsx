import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { read } from '@/lib/portal/store'
import { requireFamily, isFamilyOf } from '@/lib/portal/session'
import { passportUnlocked } from '@/lib/portal/passport'

export const metadata: Metadata = { title: 'Scan a Stamp' }

// How a student collects a stamp: a chaperone shows the destination QR code, the student points
// their phone camera at it, and the code opens the claim page. Gated on the same per-student unlock.

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const email = await requireFamily('/portal/passport/scan/')
  const { s } = await searchParams
  const data = await read()
  const mine = data.enrollments.filter((e) => isFamilyOf(email, e))
  const e = mine.find((x) => x.id === s) ?? mine[0]
  if (!e || !passportUnlocked(e)) redirect('/portal/passport/')

  return (
    <section className="ilpo-wrap">
      <div className="ilpo-top"><span><Link href={`/portal/passport/?s=${e.id}`}>&larr; Back to Passport</Link></span></div>
      <article className="ilpo-card ilpa-scan">
        <div className="ilpa-label" style={{ justifyContent: 'center' }}>Scan a Stamp</div>
        <p className="ilpo-muted" style={{ maxWidth: '34ch', margin: '0 auto' }}>
          A chaperone shows the destination QR code at each stop. Point your phone camera at it to collect today&apos;s stamp.
        </p>
        <div className="ilpa-viewfinder" aria-hidden="true">
          <span className="ilpa-bracket ilpa-vf-tl" /><span className="ilpa-bracket ilpa-vf-tr" />
          <span className="ilpa-bracket ilpa-vf-bl" /><span className="ilpa-bracket ilpa-vf-br" />
          <span className="ilpa-vf-icon">📷</span>
        </div>
        <p className="ilpo-small" style={{ maxWidth: '38ch', margin: '0 auto' }}>
          Open your phone&apos;s camera app and hold it steady over the code. A link appears, tap it, then tap Add This Stamp. Each code is live for about a minute and only works at the stop itself.
        </p>
      </article>
    </section>
  )
}
