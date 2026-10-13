import Link from 'next/link'
import { signOut } from '@/lib/portal/actions'

const LINKS = [
  { href: '/portal/admin/', label: 'Students', key: 'students' },
  { href: '/portal/admin/payments/', label: 'Payments', key: 'payments' },
  { href: '/portal/admin/trip/', label: 'Trip, forms & itinerary', key: 'trip' },
  { href: '/portal/admin/activity/', label: 'Access log', key: 'activity' },
] as const

/** Top bar for every staff page. */
export default function AdminNav({ active, email }: { active: (typeof LINKS)[number]['key']; email: string }) {
  return (
    <div className="ilad-nav">
      <div className="ilad-nav-brand">
        <span className="ilpo-hero-kicker">ILE management</span>
        <span className="ilpo-small" style={{ margin: 0 }}>Signed in as {email}</span>
      </div>
      <nav className="ilad-tabs" aria-label="Management">
        {LINKS.map((l) => (
          <Link key={l.key} href={l.href} className={`ilad-tab${l.key === active ? ' is-active' : ''}`} aria-current={l.key === active ? 'page' : undefined}>{l.label}</Link>
        ))}
      </nav>
      <form action={signOut}><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Sign out</button></form>
    </div>
  )
}
