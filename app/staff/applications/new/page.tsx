import type { Metadata } from 'next'
import Link from 'next/link'
import { requireStaff } from '@/lib/portal/session'
import StaffNav from '../../StaffNav'
import NewApplicationForm from './NewApplicationForm'

export const metadata: Metadata = { title: 'Add an Application' }

export default async function NewApplicationPage() {
  const email = await requireStaff()

  return (
    <section className="ilpo-wrap">
      <StaffNav active="applications" email={email} />
      <div className="ilpo-top"><span><Link href="/staff/applications/">← Back to Applications</Link></span></div>
      <h1 className="ilpo-h1">Add an Application</h1>
      <p className="ilpo-muted">Enter an application that came in by e-mail or on paper. It is saved here as an applicant, exactly like one submitted on the website, so you can review and accept it in the usual way. No e-mails are sent, and nothing goes to HubSpot.</p>
      <NewApplicationForm />
    </section>
  )
}
