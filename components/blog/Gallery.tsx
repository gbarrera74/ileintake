'use client'

import { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import type { Img } from '@/lib/blog/posts'

/** Photo grid with a full-screen lightbox (arrow keys, Esc, swipe). */
export default function Gallery({ images, label = 'Photo gallery' }: { images: Img[]; label?: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const close = useCallback(() => setOpen(null), [])
  const step = useCallback((d: number) => setOpen((i) => (i === null ? i : (i + d + images.length) % images.length)), [images.length])

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [open, close, step])

  const [touchX, setTouchX] = useState<number | null>(null)
  const cur = open === null ? null : images[open]
  const layout = images.length === 2 ? ' ilb-gallery--two' : images.length >= 5 ? ' ilb-gallery--many' : ''

  return (
    <>
      <div className={`ilb-gallery${layout}`} role="list" aria-label={label}>
        {images.map((img, i) => (
          <button key={img.src + i} type="button" role="listitem" className="ilb-gallery-item" onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1} of ${images.length}${img.alt ? `: ${img.alt}` : ''}`}>
            <Image src={img.src} alt={img.alt} width={img.w} height={img.h} sizes="(max-width: 560px) 50vw, (max-width: 980px) 33vw, 260px" />
            {img.caption && <span className="ilb-gallery-cap">{img.caption}</span>}
          </button>
        ))}
      </div>
      {cur && (
        <div className="ilb-lightbox" role="dialog" aria-modal="true" aria-label={label} onClick={close}
          onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
          onTouchEnd={(e) => { if (touchX !== null) { const dx = e.changedTouches[0].clientX - touchX; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1) } setTouchX(null) }}>
          <figure onClick={(e) => e.stopPropagation()}>
            <Image src={cur.src} alt={cur.alt} width={cur.w} height={cur.h} sizes="100vw" priority />
            <figcaption>{(cur.caption || cur.alt) && <span>{cur.caption || cur.alt}</span>}<span className="ilb-lightbox-count">{open! + 1} / {images.length}</span></figcaption>
          </figure>
          <button type="button" className="ilb-lightbox-btn ilb-lightbox-close" onClick={close} aria-label="Close">×</button>
          {images.length > 1 && <>
            <button type="button" className="ilb-lightbox-btn ilb-lightbox-prev" onClick={(e) => { e.stopPropagation(); step(-1) }} aria-label="Previous photo">‹</button>
            <button type="button" className="ilb-lightbox-btn ilb-lightbox-next" onClick={(e) => { e.stopPropagation(); step(1) }} aria-label="Next photo">›</button>
          </>}
        </div>
      )}
    </>
  )
}
