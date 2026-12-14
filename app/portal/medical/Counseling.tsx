'use client'

import { useState } from 'react'
import YesNo from './YesNo'
import type { MedicalFull } from '@/lib/portal/types'

const REASONS = ['Academic', 'Cancer', 'Depression', 'Divorce', 'Family issues', 'Substance abuse', 'Suicide', 'Other']

/** Counseling questions: the details only appear when either answer is yes. */
export default function Counseling({ f }: { f?: MedicalFull }) {
  const [past, setPast] = useState(f?.counselingPast)
  const [now, setNow] = useState(f?.counselingNow)
  return (
    <>
      <YesNo name="counselingPast" label="Have you been in counseling with a psychiatrist, psychologist, or other counselor within the past two years?" value={f?.counselingPast} onChange={setPast} />
      <YesNo name="counselingNow" label="Are you currently in counseling / treatment?" value={f?.counselingNow} onChange={setNow} />
      {(past === 'Yes' || now === 'Yes') && (
        <>
          <div className="ilpo-form-grid">
            <label>Reason for counseling / treatment
              <select name="counselingReason" className="ilm-input" required defaultValue={f?.counselingReason ?? ''}>
                <option value="" disabled>Select…</option>
                {REASONS.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
            <label>How long have you been seeing this counselor?<input name="counselingHowLong" className="ilm-input" defaultValue={f?.counselingHowLong ?? ''} /></label>
            <label>Counselor&apos;s name<input name="counselorName" className="ilm-input" required defaultValue={f?.counselorName ?? ''} /></label>
            <label>Clinic / hospital name<input name="counselorClinic" className="ilm-input" defaultValue={f?.counselorClinic ?? ''} /></label>
            <label>Counselor&apos;s phone<input name="counselorPhone" type="tel" className="ilm-input" required defaultValue={f?.counselorPhone ?? ''} /></label>
          </div>
          <YesNo name="counselorRelease" label="Please arrange for a release of information with your counselor so we may contact her/him. Have you done so?" value={f?.counselorRelease} />
        </>
      )}
    </>
  )
}
