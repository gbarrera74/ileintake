'use client'

import { useEffect, useRef, useState } from 'react'
import Clover from './Clover'

// A slim "add ILE Portal to your phone" bar on the dashboards. iPhones can only
// install from the Share menu, so they get instructions; Android and desktop Chrome
// and Edge get a button. Hidden inside the app, and for good once dismissed.

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
const KEY = 'ile-install-dismissed'

export default function InstallApp() {
  const [mode, setMode] = useState<'none' | 'ios' | 'button'>('none')
  const offer = useRef<InstallEvent | null>(null)

  useEffect(() => {
    let dismissed = false
    try { dismissed = localStorage.getItem(KEY) === '1' } catch { /* private window */ }
    if (dismissed || window.matchMedia('(display-mode: standalone)').matches) return
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    if (ios) { const t = setTimeout(() => setMode('ios'), 0); return () => clearTimeout(t) }
    const onOffer = (e: Event) => { e.preventDefault(); offer.current = e as InstallEvent; setMode('button') }
    const onInstalled = () => setMode('none')
    window.addEventListener('beforeinstallprompt', onOffer)
    window.addEventListener('appinstalled', onInstalled)
    return () => { window.removeEventListener('beforeinstallprompt', onOffer); window.removeEventListener('appinstalled', onInstalled) }
  }, [])

  if (mode === 'none') return null
  const dismiss = () => { try { localStorage.setItem(KEY, '1') } catch { /* private window */ } setMode('none') }
  const install = async () => {
    if (!offer.current) return
    await offer.current.prompt()
    offer.current = null
    setMode('none')
  }

  return (
    <div className="ilapp-bar" role="region" aria-label="Install the ILE Portal app">
      <span className="ilapp-icon" aria-hidden="true"><Clover size={20} /></span>
      <p>
        <strong>Get the ILE Portal app.</strong>{' '}
        {mode === 'ios' ? <>In Safari, tap the Share button, then <strong>Add to Home Screen</strong>.</> : 'Keep it one tap away, with no app store needed.'}
      </p>
      {mode === 'button' && <button type="button" className="ile-btn ile-btn--primary ile-btn--sm" onClick={install}>Install</button>}
      <button type="button" className="ilapp-close" onClick={dismiss} aria-label="Dismiss">×</button>
    </div>
  )
}
