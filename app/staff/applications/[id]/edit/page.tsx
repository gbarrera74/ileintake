import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { read } from '@/lib/portal/store'
import { requireStaff } from '@/lib/portal/session'
import { audit } from '@/lib/portal/audit'
import StaffNav from '../../../StaffNav'
import EditApplicationForm from './EditApplicationForm'

export const metadata: Metadata = { title: 'Edit application' }

export default async function EditApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff()
  const { id } = await params
  const e = (await read()).enrollments.find((x) => x.id === id)
  if (!e || !e.application) notFound()
  await audit(staff, 'opened application', `${e.student.firstName} ${e.student.lastName}`)

  return (
    <section className="ilpo-wrap">
      <StaffNav active="applications" email={staff} />
      <div className="ilpo-top"><span><Link href={`/staff/applications/${e.id}/`}>← Back to application</Link></span></div>
      <h1 className="ilpo-h1">Edit {e.student.firstName} {e.student.lastName}&apos;s application</h1>
      <p className="ilpo-muted">Fix anything that was entered wrong. Changes are saved to the application and the student record. No e-mail is sent to the family.</p>
      <EditApplicationForm id={e.id} answers={e.application.answers} />
    </section>
  )
}
