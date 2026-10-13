import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { audit } from '@/lib/portal/audit'
import FamilyDashboard from '@/app/portal/FamilyDashboard'
import StaffNav from '../../../StaffNav'

export const metadata: Metadata = { title: 'Family view' }

// Staff see a student's family dashboard exactly as the family does, read-only.
export default async function FamilyPreview({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff()
  const { id } = await params
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e) notFound()
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  await audit(staff, 'previewed family dashboard', `${e.student.firstName} ${e.student.lastName}`)
  return (
    <>
      <section className="ilpo-wrap" style={{ marginBottom: 22 }}>
        <StaffNav active="students" email={staff} />
        <div className="ilpo-top"><span><Link href={`/staff/students/${e.id}/`}>← Back to {e.student.firstName}&apos;s record</Link></span></div>
      </section>
      <FamilyDashboard enrollment={e} trip={trip} preview />
    </>
  )
}
