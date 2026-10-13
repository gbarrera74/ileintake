import type { Metadata } from 'next'
import Link from 'next/link'
import { loadEnrollment } from '@/lib/portal/load'
import { saveMedical } from '@/lib/portal/actions'
import { daysUntil } from '@/lib/portal/store'

export const metadata: Metadata = { title: 'Medical & Travel Information' }

export default async function MedicalPage({ searchParams }: { searchParams: Promise<{ s?: string; saved?: string }> }) {
  const { s, saved } = await searchParams
  const { e, trip } = await loadEnrollment(s)
  const m = e.medical
  const name = e.student.firstName
  const em = [m?.emergency[0] ?? { name: '', relation: '', phone: '' }, m?.emergency[1] ?? { name: '', relation: '', phone: '' }]
  // Passport must be valid six months past the return date.
  const passportShort = m?.passportExpiry && daysUntil(m.passportExpiry, trip.returns) < 183

  return (
    <section className="ilpo-wrap">
      <div className="ilpo-top"><span><Link href={`/portal/?s=${e.id}`}>← Back to {name}&apos;s dashboard</Link></span></div>
      <h1 className="ilpo-h1">Medical &amp; travel information</h1>
      <p className="ilpo-muted">This goes to the ILE staff who travel with {name}, so they can act quickly if needed. It&apos;s private to {name}&apos;s family and the ILE office. You can update it any time before departure.</p>
      {saved && <div className="ilpo-success" role="status">Saved — thank you. The ILE team can now see the latest information.</div>}
      {m && <p className="ilpo-small" style={{ marginTop: 0 }}>Last updated {m.updatedAt.slice(0, 10)} by {m.updatedBy}.</p>}

      <form action={saveMedical} className="ilpo-form">
        <input type="hidden" name="id" value={e.id} />

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Health</legend>
          <div className="ilpo-form-grid">
            <label className="ilpo-span2">Allergies (food, medicine, insect, other) — write &ldquo;None&rdquo; if none
              <textarea name="allergies" className="ilm-input" rows={2} defaultValue={m?.allergies ?? ''} />
            </label>
            <label className="ilpo-span2">Medications — name, dose and when it&apos;s taken, one per line
              <textarea name="medications" className="ilm-input" rows={3} defaultValue={m?.medications ?? ''} placeholder={'e.g. Albuterol inhaler — 2 puffs as needed\nZyrtec 10 mg — every morning'} />
            </label>
            <label className="ilpo-span2">Medical conditions staff should know about (asthma, diabetes, anxiety, recent injuries…)
              <textarea name="conditions" className="ilm-input" rows={2} defaultValue={m?.conditions ?? ''} />
            </label>
            <label className="ilpo-span2">Dietary needs (vegetarian, gluten-free, religious…)
              <input name="dietary" className="ilm-input" defaultValue={m?.dietary ?? ''} />
            </label>
            <label>Family doctor<input name="doctorName" className="ilm-input" defaultValue={m?.doctorName ?? ''} /></label>
            <label>Doctor&apos;s phone<input name="doctorPhone" type="tel" className="ilm-input" defaultValue={m?.doctorPhone ?? ''} /></label>
            <label>Insurance provider<input name="insuranceProvider" className="ilm-input" defaultValue={m?.insuranceProvider ?? ''} /></label>
            <label>Policy / member number<input name="insurancePolicy" className="ilm-input" defaultValue={m?.insurancePolicy ?? ''} /></label>
            <label className="ilpo-span2">Anything else we should know
              <textarea name="otherNotes" className="ilm-input" rows={2} defaultValue={m?.otherNotes ?? ''} />
            </label>
          </div>
        </fieldset>

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Emergency contacts at home</legend>
          {[0, 1].map((i) => (
            <div className="ilpo-form-grid ilpo-form-grid--3" key={i}>
              <label>Name{i === 0 && ' *'}<input name={`e${i + 1}Name`} className="ilm-input" defaultValue={em[i].name} required={i === 0} /></label>
              <label>Relationship<input name={`e${i + 1}Relation`} className="ilm-input" defaultValue={em[i].relation} /></label>
              <label>Phone{i === 0 && ' *'}<input name={`e${i + 1}Phone`} type="tel" className="ilm-input" defaultValue={em[i].phone} required={i === 0} /></label>
            </div>
          ))}
        </fieldset>

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Passport</legend>
          <div className="ilpo-form-grid">
            <label>Full name exactly as on the passport<input name="passportName" className="ilm-input" defaultValue={m?.passportName ?? ''} /></label>
            <label>Expiry date<input name="passportExpiry" type="date" className="ilm-input" defaultValue={m?.passportExpiry ?? ''} /></label>
          </div>
          {passportShort && <p className="ilpo-alert">This passport expires less than six months after the trip ends. Please renew it before departure.</p>}
          <p className="ilpo-small">Upload a photo of the passport page on the <Link href={`/portal/documents/?s=${e.id}`}>forms &amp; documents page</Link>.</p>
        </fieldset>

        <fieldset className="ilpo-card ilpo-fieldset">
          <legend>Consent</legend>
          <label className="ilpo-consent">
            <input type="checkbox" name="consentTreatment" defaultChecked={m?.consentTreatment ?? false} required />
            <span>As {name}&apos;s parent or guardian, I authorise ILE staff to seek emergency medical treatment for {name} if I cannot be reached, and I confirm the information above is accurate.</span>
          </label>
        </fieldset>

        <button type="submit" className="ile-btn ile-btn--primary">Save medical &amp; travel information</button>
      </form>
    </section>
  )
}
