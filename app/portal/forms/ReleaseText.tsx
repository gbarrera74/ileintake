import type { ReleaseBlock } from '@/lib/portal/release'

/** The release, either the current text or the copy saved with a signature. */
export default function ReleaseText({ blocks }: { blocks: ReleaseBlock[] }) {
  return (
    <div className="ilpo-release">
      {blocks.map((b, i) => (b.t === 'h' ? <h3 key={i}>{b.text}</h3> : b.t === 'li' ? <p key={i} className="ilpo-release-li">{b.text}</p> : <p key={i}>{b.text}</p>))}
    </div>
  )
}
