import Link from 'next/link'
import Image from 'next/image'
import type { LegacyPage } from '@/lib/content/pages'

export default function AmbassadorGrid({ items }: { items: LegacyPage[] }) {
  return (
    <div className="ilb-amb-grid">
      {items.map((x) => (
        <Link key={x.slug} href={`/${x.slug}/`} className="ilb-amb-card">
          <div className="ilb-amb-img">
            {x.photo && <Image src={x.photo} alt="" width={400} height={480} sizes="(max-width: 560px) 50vw, 260px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
          </div>
          <div className="ilb-amb-body">
            <strong>{x.name}</strong>
            <span>Class of {x.year}</span>
          </div>
        </Link>
      ))}
    </div>
  )
}
