import Link from 'next/link'
import Image from 'next/image'
import type { Block } from '@/lib/blog/posts'
import Gallery from './Gallery'

// Block `html` comes from scripts/import-legacy.py, which escapes all text and
// emits only <a>, <strong>, <em>, <br> — see the Block type in lib/blog/posts.
const html = (s: string) => ({ __html: s })

export default function PostBody({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'p': return <p key={i} dangerouslySetInnerHTML={html(b.html)} />
          case 'h': return b.level === 2
            ? <h2 key={i} dangerouslySetInnerHTML={html(b.html)} />
            : <h3 key={i} dangerouslySetInnerHTML={html(b.html)} />
          case 'list': {
            const L = b.ordered ? 'ol' : 'ul'
            return <L key={i}>{b.items.map((it, j) => <li key={j} dangerouslySetInnerHTML={html(it)} />)}</L>
          }
          case 'quote': return (
            <blockquote key={i} className="ilb-quote">
              <p dangerouslySetInnerHTML={html(b.html)} />
              {b.cite && <cite>{b.cite}</cite>}
            </blockquote>
          )
          case 'img': return (
            <figure key={i} className="ilb-figure">
              <Image src={b.src} alt={b.alt} width={b.w} height={b.h} sizes="(max-width: 820px) 100vw, 760px" />
              {(b.caption || b.alt) && <figcaption>{b.caption || b.alt}</figcaption>}
            </figure>
          )
          case 'gallery': return <div key={i} className="ilb-wide"><Gallery images={b.images} /></div>
          case 'video': return (
            <div key={i} className="ilb-video">
              <iframe
                src={b.provider === 'youtube' ? `https://www.youtube-nocookie.com/embed/${b.id}` : `https://player.vimeo.com/video/${b.id}?dnt=1`}
                title="Video" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen
              />
            </div>
          )
          // Our own Markdown, rendered at import time — see scripts/import-ile-posts.mjs.
          case 'html': return <div key={i} className="ilb-md" dangerouslySetInnerHTML={html(b.html)} />
          case 'button': return (
            <p key={i} className="ilb-button-row"><Link href={b.href} className="ile-btn ile-btn--primary">{b.label}</Link></p>
          )
        }
      })}
    </>
  )
}
