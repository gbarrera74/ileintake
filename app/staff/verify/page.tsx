import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireStaff, stepUpOk, safeNext, STEPUP_MINUTES } from '@/lib/portal/session'
import StaffNav from '../StaffNav'
import StepUpForm from './StepUpForm'

export const metadata: Metadata = { title: 'Confirm It’s You' }

// Medical details, passport scans and the travel roster ask for a fresh authenticator code.
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const email = await requireStaff()
  const next = safeNext((await searchParams).next)
  if (await stepUpOk()) redirect(next)
  return (
    <section className="ilpo-wrap">
      <StaffNav active="students" email={email} />
      <div className="ilpo-card ilpo-form" style={{ maxWidth: 460 }}>
        <h1 className="ilpo-h1">Confirm It&apos;s You</h1>
        <p className="ilpo-muted">Medical details, passport scans, and insurance cards are extra private. Enter the 6-digit code from your authenticator app to open them. Once you have, they stay open for {STEPUP_MINUTES} minutes.</p>
        <StepUpForm next={next} />
      </div>
    </section>
  )
}
