'use client'

import { useEffect, useState } from 'react'

// Shows the live QR code for a destination and refreshes it as it rotates. The code itself is
// generated server-side (see route.ts); this only fetches the current one every few seconds so the
// chaperone's screen always shows a valid code. No student data is involved.

export default function RotatingQR({ destId }: { destId: string }) {
  const [png, setPng] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const r = await fetch(`/staff/passport/qr/${destId}/code/`, { cache: 'no-store' })
        if (!r.ok) throw new Error(String(r.status))
        const data = (await r.json()) as { png: string }
        if (alive) { setPng(data.png); setError(false) }
      } catch {
        if (alive) setError(true)
      }
    }
    load()
    const t = setInterval(load, 20_000) // well within the one-minute window
    return () => { alive = false; clearInterval(t) }
  }, [destId])

  return (
    <div className="ilpa-qr" aria-label="Live QR code">
      {png
        // eslint-disable-next-line @next/next/no-img-element -- a data-URL QR code, regenerated client-side as it rotates
        ? <img src={png} alt="Scan this code to collect the stamp" />
        : <div style={{ display: 'grid', placeItems: 'center', height: '100%', color: 'var(--ile-green-900)' }}>{error ? 'Could not load the code.' : 'Loading…'}</div>}
    </div>
  )
}
