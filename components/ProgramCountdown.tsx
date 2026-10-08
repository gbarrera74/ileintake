'use client'

import { useEffect, useState } from 'react'

/** "263 days to go" until departure, counted in Boston time. Renders the fallback until mounted. */
export default function ProgramCountdown({ departs, fallback }: { departs: string; fallback: string }) {
  const [days, setDays] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
      setDays(Math.round((Date.parse(departs) - Date.parse(today)) / 86_400_000))
    }
    tick()
    const id = setInterval(tick, 60 * 60 * 1000)
    return () => clearInterval(id)
  }, [departs])

  if (days === null || days < 0) return <span className="ilt-pass-count-label">{fallback}</span>
  if (days === 0) return <><strong className="ilt-pass-count-num">Today</strong><span className="ilt-pass-count-label">wheels up from Logan</span></>
  return (
    <>
      <strong className="ilt-pass-count-num">{days}</strong>
      <span className="ilt-pass-count-label">{days === 1 ? 'day' : 'days'} until wheels up</span>
    </>
  )
}
