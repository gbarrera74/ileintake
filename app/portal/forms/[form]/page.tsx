import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { loadEnrollment, qs } from '@/lib/portal/load'
import PreviewBar from '../../PreviewBar'
import { daysUntil, isGuardian, isoToday } from '@/lib/portal/store'
import { onlineForm, passportOf, sectionsFor } from '@/lib/portal/online'
import { releaseBlocks } from '@/lib/portal/release'
import OnlineForm from '../OnlineForm'
import ReleaseText from '../ReleaseText'
import PrintButton from '../PrintButton'

export const metadata: Metadata = { title: 'Forms' }

export default async function OnlineFormPage({ params, searchParams }: { params: Promise<{ form: string }>; searchParams: Promise<{ s?: string; saved?: string; preview?: string }> }) {
  const form = onlineForm((await params).form)
  if (!form) notFound()
  const { s, saved, preview: pv } = await searchParams
  const { e, trip, email, preview } = await loadEnrollment(s, `/portal/forms/${form.id}/`, pv)
  const name = e.student.firstName
  const done = e.online?.[form.id]
  const guardian = isGuardian(e, email)
  const blocked = form.guardianOnly && !guardian && !preview
  const signed = form.id === 'release' ? done : undefined
  const passport = passportOf(e)
  const passportShort = form.id === 'passport' && done && daysUntil(passport.expiry, trip.returns) < 183

  const initial: Record<string, string> = done?.answers
    ?? (form.id === 'release' ? { studentDate: isoToday(), parent1Date: isoToday() }
      : form.id === 'passport' ? { firstName: e.student.firstName, middleName: e.profile?.middleName ?? '', lastName: e.student.lastName, expiry: passport.expiry }
      : {})

  return (
    <section className="ilpo-wrap">
      {preview && <PreviewBar id={e.id} />}
      <div className="ilpo-top"><span><Link href={`/portal/documents/${qs(e.id, preview)}`}>← Back to {name}&apos;s forms</Link></span></div>
      <h1 className="ilpo-h1">{form.title}</h1>
      <p className="ilpo-muted">{{
        release: `For ${name} and a parent or guardian. Please read it all together, then sign at the bottom of the page.`,
        flight: `The group flies together from Boston’s Logan Airport (BOS). Tell us how ${name} is getting there and home.`,
        passport: `We need ${name}’s passport details to book the group flight. Please have the passport with you.`,
        credit: `It may be possible for ${name} to receive high school credit for the Irish Life Experience.`,
      }[form.id]}</p>
      {saved && <div className="ilpo-success" role="status">{form.id === 'release' ? 'Signed. Thank you! The ILE office has your release.' : 'Saved. Thank you! The ILE office has the latest version.'}</div>}

      {form.id === 'flight' && (
        <article className="ilpo-card">
          <h2>Group flights</h2>
          <dl className="ilpo-dl"><dt>To Ireland</dt><dd>{trip.outboundFlight}</dd><dt>Home to Boston</dt><dd>{trip.returnFlight}</dd></dl>
          <p className="ilpo-small">Booking a connecting flight? Leave plenty of time at Logan in both directions. If you’re not sure a flight will work, call us first at 855-IRISH-LIFE.</p>
        </article>
      )}
      {form.id === 'passport' && (
        <article className="ilpo-card">
          <p style={{ margin: 0 }}>The passport must be valid for at least six months after the return date. Please also upload a photo of the passport’s photo page under <Link href={`/portal/documents/${qs(e.id, preview)}`}>Forms &amp; documents</Link>.</p>
          {passportShort && <p className="ilpo-alert">This passport expires less than six months after the trip ends. Please renew it before departure.</p>}
        </article>
      )}
      {form.id === 'credit' && (
        <article className="ilpo-card ilpo-release">
          <p>This is something that you must arrange yourself with your school. Prior to granting credit for your Irish Life Experience summer, your school may have certain conditions and/or state legal requirements such as:</p>
          <p className="ilpo-release-li">A specified amount of classroom time dedicated to a particular subject matter.</p>
          <p className="ilpo-release-li">Registration for independent study credit in advance.</p>
          <p className="ilpo-release-li">Additional requirements as established by a principal or teacher.</p>
          <p>If you wish to obtain credit for the Irish Life Experience, we strongly recommend that you check now with someone from your school. <strong>Your school, not the Irish Life Experience, decides whether you receive credit for participation.</strong> Upon your request, we will be happy to provide a class syllabus and course requirements to your school in advance before the trip.</p>
          <p>In September, after submittal of your Irish Life Experience notebook, we will send an official letter to the appropriate person at your school summarizing your participation and courses successfully completed.</p>
        </article>
      )}
      {form.id === 'release' && (
        <article className="ilpo-card ilpo-notary ilpo-noprint">
          <h2>This release must be notarized and mailed</h2>
          <ol>
            <li>Read it together and sign it online at the bottom of this page.</li>
            <li>Print it, then {name} and a parent or guardian sign the printed copy in front of a notary public.</li>
            <li>Mail the signed, notarized original to the ILE office. We need the original paper copy, not a scan or photo.</li>
          </ol>
          <div className="ilpo-mailto">
            <strong>Mail the original to:</strong>
            {trip.mailingAddress ? <address>{trip.mailingAddress}</address> : <p>Call 855-IRISH-LIFE or email info@irishlifeexperience.com for our mailing address.</p>}
          </div>
          <p style={{ margin: '12px 0 0' }}><PrintButton /></p>
          <p className="ilpo-small">{e.checklist.find((c) => c.key === 'agreement')?.done ? 'We have your notarized original. Thank you!' : 'It will show as received on your dashboard once the original arrives.'}</p>
        </article>
      )}
      {form.id === 'release' && (
        <article className="ilpo-card ilpo-release-print">
          <ReleaseText blocks={signed?.terms ?? releaseBlocks(trip.departs.slice(0, 4))} />
          <div className="ilpo-print-only ilpo-sign-lines">
            <p>Student name: {e.student.firstName} {e.student.lastName}</p>
            <p>Student signature: ______________________________ Date: ____________</p>
            <p>Parent / guardian signature: ______________________________ Date: ____________</p>
            <p>Parent / guardian signature: ______________________________ Date: ____________</p>
            <h3>Notary</h3>
            <p>State of ____________________ County of ____________________</p>
            <p>Signed and sworn before me on ____________ by ________________________________</p>
            <p>Notary public signature: ______________________________</p>
            <p>My commission expires: ____________ &nbsp;&nbsp; (Seal)</p>
          </div>
        </article>
      )}

      {signed ? (
        <article className="ilpo-card ilpo-noprint">
          <h2>Signed <em className="ilpo-chip ilpo-chip--paid">{new Date(signed.submittedAt).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'America/New_York' })}</em></h2>
          <dl className="ilpo-dl">
            <dt>Student</dt><dd>{signed.answers.studentName}</dd>
            <dt>Parent or guardian</dt><dd>{[signed.answers.parent1Name, signed.answers.parent2Name].filter(Boolean).join(' and ')}</dd>
          </dl>
          <p className="ilpo-small">Need to change something? Call 855-IRISH-LIFE and we&apos;ll reopen it for you.</p>
        </article>
      ) : blocked ? (
        <div className="ilpo-alert">A parent or guardian needs to sign this. Ask them to sign in with their own email, then sign it together.</div>
      ) : (
        <fieldset disabled={preview} className="ilpo-lock ilpo-noprint"><OnlineForm enrollmentId={e.id} form={form.id} sections={sectionsFor(form.id, trip)} initial={initial} submit={form.submit} /></fieldset>
      )}
    </section>
  )
}
