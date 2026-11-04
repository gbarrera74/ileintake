import type { Metadata, Viewport } from 'next'

// Makes the login, family and staff pages installable as the "ILE Portal" app on a
// phone or computer. There's deliberately no service worker: these pages hold
// medical and payment details, which shouldn't be stored on the device for offline use.
export const appMetadata: Metadata = {
  manifest: '/portal.webmanifest',
  appleWebApp: { capable: true, title: 'ILE Portal', statusBarStyle: 'default' },
}
export const appViewport: Viewport = { themeColor: '#16401F' }
