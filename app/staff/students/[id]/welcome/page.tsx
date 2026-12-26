import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { stripeEnabled } from '@/lib/portal/stripe'
import { buildWelcome } from '@/lib/portal/welcome'
import StaffNav from '../../../StaffNav'

export const metadata: Metadata = { title: 'Welcome e-mail preview' }

// Shows staff exactly what the acceptance & welcome email will look like for this family.
export default async function WelcomePreview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ to?: string }> }) {
  const staff = await requireStaff()
  const { id } = await params
  const { to } = await searchParams
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e) notFound()
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  const student = to === 'student' && e.student.email
  const g = e.guardians[0] ?? { name: '', email: 'parent@example.com' }
  const who = student ? { name: e.student.firstName, email: e.student.email!, isStudent: true } : { name: g.name, email: g.email, isStudent: false }
  const msg = buildWelcome(e, trip, who, '#', { stripe: stripeEnabled(), attached: who.isStudent ? [] : trip.forms.map((f) => f.title) })

  return (
    <section className="ilpo-wrap">
      <StaffNav active="students" email={staff} />
      <div className="ilpo-top">
        <span><Link href={`/staff/students/${e.id}/`}>← Back to {e.student.firstName} {e.student.lastName}</Link></span>
        {e.student.email && (
          <Link href={student ? `/staff/students/${e.id}/welcome/` : `/staff/students/${e.id}/welcome/?to=student`} className="ile-btn ile-btn--ghost ile-btn--sm">
            {student ? 'Show parent version' : 'Show student version'}
          </Link>
        )}
      </div>
      <h1 className="ilpo-h1">Welcome E-mail Preview</h1>
      <p className="ilpo-muted"><strong>To:</strong> {who.email} · <strong>Subject:</strong> {msg.subject}</p>
      {!who.isStudent && trip.forms.length > 0 && <p className="ilpo-small">Attached: {trip.forms.map((f) => f.fileName).join(', ')}</p>}
      <iframe title="Welcome e-mail" srcDoc={msg.html} className="ilpo-email-frame" sandbox="" />
    </section>
  )
}
