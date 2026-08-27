'use client'

import { useEffect, useRef } from 'react'

/**
 * Non-render-blocking Google Fonts loader.
 *
 * A plain <link rel="stylesheet"> to fonts.googleapis.com is render-blocking.
 * We load it with media="print" so the browser fetches the CSS without blocking
 * first paint, then flip media to "all" once available (onLoad + a hydration
 * effect that covers the race where the sheet loads before onLoad attaches).
 * <noscript> keeps fonts working with JS disabled. display=swap avoids FOIT.
 *
 * Fonts mirror ILE's existing brand: Quicksand (headings, rounded/friendly),
 * Open Sans (body), Dancing Script (whimsical Irish-greeting accents).
 */
const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Quicksand:wght@400;500;600;700&family=Open+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Dancing+Script:wght@600;700&display=swap'

export default function GoogleFonts() {
  const ref = useRef<HTMLLinkElement>(null)

  useEffect(() => {
    const link = ref.current
    if (link && link.media !== 'all') link.media = 'all'
  }, [])

  return (
    <>
      <link
        ref={ref}
        rel="stylesheet"
        href={FONT_HREF}
        media="print"
        onLoad={(e) => {
          ;(e.currentTarget as HTMLLinkElement).media = 'all'
        }}
      />
      <noscript>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href={FONT_HREF} />
      </noscript>
    </>
  )
}
