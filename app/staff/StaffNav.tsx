import Link from 'next/link'
import { staffSignOut } from '@/lib/portal/actions'
import { read } from '@/lib/portal/store'
import { isOwner } from '@/lib/portal/session'

const LINKS = [
  { href: '/staff/applications/', label: 'Applications', key: 'applications' },
  { href: '/staff/', label: 'Students', key: 'students' },
  { href: '/staff/tracker/', label: 'Tracker', key: 'tracker' },
  { href: '/staff/payments/', label: 'Payments', key: 'payments' },
  { href: '/staff/emails/', label: 'Emails', key: 'emails' },
  { href: '/staff/donations/', label: 'Donations', key: 'donations' },
  { href: '/staff/trip/', label: 'Trip, forms & itinerary', key: 'trip' },
  { href: '/staff/import/', label: 'Import', key: 'import' },
  { href: '/staff/team/', label: 'Staff logins', key: 'team' },
  { href: '/staff/activity/', label: 'Access log', key: 'activity' },
] as const

/** Top bar for every staff page. */
export default async function StaffNav({ active, email }: { active: (typeof LINKS)[number]['key']; email: string }) {
  const owner = isOwner(await read(), email)
  return (
    <div className="ilad-nav">
      <div className="ilad-nav-brand">
        <span className="ilpo-hero-kicker">ILE management</span>
        <span className="ilpo-small" style={{ margin: 0 }}>Signed in as {email}</span>
      </div>
      <nav className="ilad-tabs" aria-label="Management">
        {LINKS.filter((l) => owner || l.key !== 'team').map((l) => (
          <Link key={l.key} href={l.href} className={`ilad-tab${l.key === active ? ' is-active' : ''}`} aria-current={l.key === active ? 'page' : undefined}>{l.label}</Link>
        ))}
      </nav>
      <form action={staffSignOut}><button type="submit" className="ile-btn ile-btn--ghost ile-btn--sm">Sign out</button></form>
    </div>
  )
}
