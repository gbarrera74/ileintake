import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import StaffNav from '../../../StaffNav'
import RotatingQR from './RotatingQR'

export const metadata: Metadata = { title: 'Show a QR Code' }

// A chaperone shows this on their phone at a stop. The code rotates about every minute and is tied
// to this destination, so a screenshot passed around later, or scanned off-site, will not award a
// stamp. Students point their camera at it to collect the stamp.

export default async function ShowQR({ params }: { params: Promise<{ destId: string }> }) {
  const staff = await requireStaff()
  const { destId } = await params
  const data = await read()
  const dest = data.destinations?.find((d) => d.id === destId)
  if (!dest) notFound()

  return (
    <section className="ilpo-wrap">
      <StaffNav active="passport" email={staff} />
      <div className="ilpo-top"><span><Link href="/staff/passport/season/">&larr; Destinations and Season</Link></span></div>
      <h1 className="ilpo-h1">{dest.name}</h1>
      <article className="ilpo-card">
        <div className="ilpa-qrbox">
          <RotatingQR destId={dest.id} />
          <div className="ilpa-qr-meta">
            <b>{dest.art ?? ''} {dest.name}</b>
            <span className="ilpa-qr-live">Live code, refreshes every minute</span>
            <p className="ilpo-small" style={{ maxWidth: '40ch' }}>
              Hold this up at the stop. Students open their phone camera and point it at the code, then tap Add This Stamp. The code only works here and now: scanning a screenshot later will not collect the stamp. If there is no signal, award the stamp by hand from the student&apos;s passport page instead.
            </p>
            <Link href="/staff/passport/award/" className="ile-btn ile-btn--ghost ile-btn--sm" style={{ marginTop: 12 }}>Award by Hand Instead</Link>
          </div>
        </div>
      </article>
    </section>
  )
}
