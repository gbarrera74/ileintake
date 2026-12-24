import type { Metadata } from 'next'
import Link from 'next/link'
import { loadEnrollment, qs } from '@/lib/portal/load'
import PreviewBar from '../PreviewBar'
import { saveMedical } from '@/lib/portal/actions'
import { isGuardian } from '@/lib/portal/store'
import { HISTORY } from '@/lib/portal/online'
import { parts } from '@/lib/program'
import YesNo from './YesNo'
import Counseling from './Counseling'

export const metadata: Metadata = { title: 'Medical Form' }

export default async function MedicalPage({ searchParams }: { searchParams: Promise<{ s?: string; saved?: string; incomplete?: string; preview?: string }> }) {
  const { s, saved, incomplete, preview: pv } = await searchParams
  const { e, trip, email, preview } = await loadEnrollment(s, '/portal/medical/', pv)
  const m = e.medical
  const name = e.student.firstName
  const em = [m?.emergency[0] ?? { name: '', relation: '', phone: '' }, m?.emergency[1] ?? { name: '', relation: '', phone: '' }]
  const f = m?.full
  const due = `June 1, ${trip.departs.slice(0, 4)}`
  const day = (iso: string) => { const p = parts(iso.slice(0, 10)); return `${p.month} ${p.day}, ${p.year}` }

  return (
    <section className="ilpo-wrap">
      {preview && <PreviewBar id={e.id} />}
      <div className="ilpo-top"><span><Link href={`/portal/documents/${qs(e.id, preview)}`}>← Back to {name}&apos;s forms</Link></span></div>
      <h1 className="ilpo-h1 ilpo-h1--script">Medical Form</h1>
      <p className="ilpo-muted">Required for every student. Please complete it by {due}. It&apos;s private: Only {name}&apos;s family and the ILE Team can see it. You can update it any time before departure.</p>
      {saved && <div className="ilpo-success" role="status">Saved. Thank you! The ILE Team can now see the latest information.</div>}
      {incomplete && <div className="ilpo-alert" role="alert">That wasn&apos;t saved because some required answers were missing. Please complete every section and try again.</div>}
      {m && !f && <div className="ilpo-announce" role="note">Thank you for what you&apos;ve already entered. The full medical form is now here, so please answer the new questions and sign at the bottom.</div>}
      {m && <p className="ilpo-small" style={{ marginTop: 0 }}>Last updated {day(m.updatedAt)} by {m.updatedBy}.</p>}

      <article className="ilpo-card ilpo-release">
        <h3>Please Note</h3>
        <p className="ilpo-release-li">Every item in every section must be completed. Write “None” or “N/A” for anything that doesn&apos;t apply. Any item or section that is not completed will require written or telephone follow-up and a follow-up fee.</p>
        <p className="ilpo-release-li">Please upload both sides of the insurance card that covers {name} under <Link href={`/portal/documents/${qs(e.id, preview)}`}>Forms and Documents</Link>.</p>
        <p className="ilpo-release-li">Please supply the Irish Life Experience with a $100 medical deposit, preferably by check.</p>
        <p className="ilpo-release-li">The physical examination must take place within twelve months of the Irish Life Experience start date.</p>
        <p className="ilpo-release-li">Your place on the Irish Life Experience is confirmed when we receive all forms. This medical form is a particularly important way to ensure a safe and enjoyable experience for you.</p>
        <p>If your child is or has been on any medication, including for ADD/ADHD, they must continue to take it while on the Irish Life Experience. The Irish Life Experience Staff will also collect and distribute all medication to students during the program to ensure that students are taking their medication on time and with the proper dosage.</p>
      </article>

      {!preview && !isGuardian(e, email) ? <div className="ilpo-alert">A parent or guardian needs to complete and sign this form. Ask them to sign in with their own e-mail.</div> : (
      <form action={saveMedical} className="ilpo-form"><fieldset disabled={preview} className="ilpo-lock">
        <input type="hidden" name="id" value={e.id} />

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Medical History</legend>
          <p className="ilpo-small" style={{ marginTop: 0 }}>Does {name} have, or has {name} ever had, any of these?</p>
          <div className="ilpo-history-grid">
            {HISTORY.map((h, i) => <YesNo key={h} name={`h${i}`} label={h} value={f?.history[h]} />)}
          </div>
          <label>If you answered yes to any of these, please explain: Specific conditions, symptoms, and any restrictions.
            <textarea name="conditions" className="ilm-input" rows={4} defaultValue={m?.conditions ?? ''} />
          </label>
        </fieldset>

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Allergies, Medications, and Health</legend>
          <div className="ilpo-form-grid">
            <label className="ilpo-span2">Allergies: Each allergy, the reaction, and any medication required, one per line. Write “None” if none. *
              <textarea name="allergies" className="ilm-input" rows={3} required defaultValue={m?.allergies ?? ''} placeholder={'e.g. Peanuts: Hives and swelling, carries an EpiPen'} />
            </label>
            <label className="ilpo-span2">Medications: Name, the condition it&apos;s for, dosage and when it&apos;s taken, and side effects, one per line. Write “None” if none. *
              <textarea name="medications" className="ilm-input" rows={3} required defaultValue={m?.medications ?? ''} placeholder={'e.g. Albuterol inhaler: asthma, 2 puffs as needed, no side effects'} />
            </label>
            <label>Date of Last Tetanus Immunization *<input name="tetanus" type="date" required className="ilm-input" defaultValue={f?.tetanus ?? ''} /></label>
            <label>Dietary Needs (Vegetarian, Gluten-Free, Religious…)
              <input name="dietary" className="ilm-input" defaultValue={m?.dietary ?? ''} />
            </label>
            <label>Blood Type<input name="bloodType" className="ilm-input" defaultValue={f?.bloodType ?? ''} /></label>
            <label>Height<input name="height" className="ilm-input" defaultValue={f?.height ?? ''} placeholder="e.g. 5 ft 6 in" /></label>
            <label>Weight<input name="weight" className="ilm-input" defaultValue={f?.weight ?? ''} placeholder="e.g. 140 lb" /></label>
            <label>Family Doctor<input name="doctorName" className="ilm-input" defaultValue={m?.doctorName ?? ''} /></label>
            <label>Doctor&apos;s Phone<input name="doctorPhone" type="tel" className="ilm-input" defaultValue={m?.doctorPhone ?? ''} /></label>
            <label>Health/Hospitalization Plan *<input name="insuranceProvider" required className="ilm-input" defaultValue={m?.insuranceProvider ?? ''} /></label>
            <label>Policy Number/Group Name *<input name="insurancePolicy" required className="ilm-input" defaultValue={m?.insurancePolicy ?? ''} /></label>
            <label>Phone of Insurance Company or Agent<input name="insurancePhone" type="tel" className="ilm-input" defaultValue={f?.insurancePhone ?? ''} /></label>
            <div className="ilpo-span2"><YesNo name="overseasCover" label={`Does ${name} have valid overseas insurance/medical coverage?`} value={f?.overseasCover} /></div>
            <div className="ilpo-span2"><YesNo name="immunizationsCurrent" label={`Are ${name}’s immunizations up to date?`} value={f?.immunizationsCurrent} /></div>
            <label>Swimming Ability
              <select name="canSwim" className="ilm-input" defaultValue={f?.canSwim ?? ''}>
                <option value="">Select…</option>
                <option>Non-Swimmer</option>
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Strong</option>
              </select>
            </label>
            <label>Biking Ability
              <select name="canBike" className="ilm-input" defaultValue={f?.canBike ?? ''}>
                <option value="">Select…</option>
                <option>Doesn&apos;t Ride</option>
                <option>Beginner</option>
                <option>Comfortable</option>
                <option>Confident</option>
              </select>
            </label>
            <label className="ilpo-span2">Anything else we should know?
              <textarea name="otherNotes" className="ilm-input" rows={2} defaultValue={m?.otherNotes ?? ''} />
            </label>
          </div>
        </fieldset>

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Counseling</legend>
          <Counseling f={f} />
        </fieldset>

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Emergency Contacts at Home</legend>
          <p className="ilpo-small" style={{ marginTop: 0 }}>A parent or guardian first, then someone other than a parent.</p>
          {[0, 1].map((i) => (
            <div className="ilpo-form-grid ilpo-form-grid--3" key={i}>
              <label>Name{i === 0 && ' *'}<input name={`e${i + 1}Name`} className="ilm-input" defaultValue={em[i].name} required={i === 0} /></label>
              <label>Relationship<input name={`e${i + 1}Relation`} className="ilm-input" defaultValue={em[i].relation} /></label>
              <label>Phone{i === 0 && ' *'}<input name={`e${i + 1}Phone`} type="tel" className="ilm-input" defaultValue={em[i].phone} required={i === 0} /></label>
            </div>
          ))}
        </fieldset>

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Permission and Signatures</legend>
          <div className="ilpo-release">
            <p>By signing this, you also grant permission to the Irish Life Experience and/or its assigns to hospitalize, treat, and order injections, anesthesia, or surgery of the child/ward. You further authorize the Irish Life Experience to use non-prescription medicine in the event of minor injuries and/or ailments. You understand and agree to pay all costs associated with medical care and transportation, including the cost of any evacuation, treatment, or medications. All information will remain confidential.</p>
            <p>If the applicant has a pre-existing condition or injury that is not indicated on the medical form, and they are subsequently forced to leave the program because of that condition, then the applicant/parent and/or guardian will be responsible for an exit fee and will not receive any refund.</p>
          </div>
          <label className="ilpo-consent">
            <input type="checkbox" name="consentTreatment" required />
            <span>As {name}&apos;s parent or guardian, I grant the permission above and confirm that everything on this form is complete and accurate.</span>
          </label>
          <div className="ilpo-form-grid">
            <label>Student Signature: Type Full Name *<input name="studentSignature" className="ilm-input" required maxLength={200} autoComplete="off" /></label>
            <label>Parent or Guardian Signature: Type Full Name *<input name="parentSignature" className="ilm-input" required maxLength={200} autoComplete="off" /></label>
          </div>
          {f && <p className="ilpo-small">Last signed {day(f.signedAt)} by {f.studentSignature} and {f.parentSignature}. If you change anything, please sign again.</p>}
        </fieldset>

        <button type="submit" className="ile-btn ile-btn--primary">Sign and Save Medical Form</button>
      </fieldset></form>
      )}
    </section>
  )
}
