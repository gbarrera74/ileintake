// The forms families complete on the portal itself, rebuilt from ILE's old website:
// the signed release, flights, passport and high school credit. (Medical has its own
// page, app/portal/medical.) Shared by the form, its save action and the staff pages.
import type { Enrollment, Medical, OnlineFormId, Trip } from './types'
import { parts } from '@/lib/program'

export type OnlineField = {
  name: string
  label: string
  type: 'text' | 'email' | 'tel' | 'date' | 'time' | 'radio' | 'textarea'
  options?: string[]
  optional?: boolean
  /** Spans the full width. */
  wide?: boolean
  /** Only asked (and only required) when an earlier question has this answer. */
  showIf?: { name: string; value: string }
}
export type OnlineSection = { title: string; intro?: string; fields: OnlineField[] }
export type OnlineFormDef = {
  id: OnlineFormId
  title: string
  short: string // what it's for, on the forms page
  required: boolean
  /** Only a parent or guardian on the enrollment may submit it. */
  guardianOnly?: boolean
  submit: string
}

// Listed in alphabetical order by title (families and staff see them this way).
export const ONLINE_FORMS: OnlineFormDef[] = [
  { id: 'flight', title: 'Flight Information', short: 'Connecting flights to and from Boston, and any extended stay.', required: true, submit: 'Save Flight Information' },
  { id: 'credit', title: 'High School Credit', short: 'Only if you’d like school credit for the summer.', required: false, submit: 'Submit' },
  { id: 'release', title: 'Participant and Parent Release', short: 'Read it together, then sign online.', required: true, guardianOnly: true, submit: 'Sign and Submit' },
  { id: 'passport', title: 'Passport Information', short: 'The details printed on the student’s passport.', required: true, submit: 'Save Passport Information' },
]
export const REQUIRED_ONLINE = ONLINE_FORMS.filter((f) => f.required)
export const onlineForm = (id: string) => ONLINE_FORMS.find((f) => f.id === id)
export const onlineDone = (e: Enrollment, id: OnlineFormId) => Boolean(e.online?.[id])

const YES_NO = ['Yes', 'No']
const day = (iso: string) => { const p = parts(iso); return `${p.weekday}, ${p.month} ${p.day}, ${p.year}` }

const leg = (k: 'in' | 'out', question: string): OnlineField[] => {
  const showIf = { name: `${k}Connecting`, value: 'Yes' }
  return [
    { name: `${k}Connecting`, label: question, type: 'radio', options: YES_NO, wide: true },
    { name: `${k}Airline`, label: 'Airline', type: 'text', showIf },
    { name: `${k}Flight`, label: 'Flight Number', type: 'text', showIf },
    { name: `${k}Confirmation`, label: 'Airline Confirmation or Record Locator', type: 'text', showIf, optional: true },
    { name: `${k}City`, label: k === 'in' ? 'Departing City' : 'Destination City', type: 'text', showIf, wide: true },
    { name: `${k}Departs`, label: 'Time Departing', type: 'time', showIf },
    { name: `${k}Arrives`, label: 'Time Arriving', type: 'time', showIf },
    { name: `${k}Minor`, label: 'Is the student flying this leg as an unaccompanied minor?', type: 'radio', options: YES_NO, wide: true, showIf },
  ]
}

export function sectionsFor(id: OnlineFormId, trip: Pick<Trip, 'departs' | 'returns'>): OnlineSection[] {
  switch (id) {
    case 'release': return [
      { title: 'Student Signature', fields: [
        { name: 'studentName', label: 'Student’s full name, typed as a signature.', type: 'text' },
        { name: 'studentDate', label: 'Today’s Date', type: 'date' },
      ] },
      { title: 'Parent or Guardian Signature', fields: [
        { name: 'parent1Name', label: 'Parent or guardian’s full name, typed as a signature.', type: 'text' },
        { name: 'parent1Date', label: 'Today’s Date', type: 'date' },
      ] },
      { title: 'Second Parent or Guardian (Optional)', fields: [
        { name: 'parent2Name', label: 'Second parent or guardian’s full name, typed as a signature.', type: 'text', optional: true },
        { name: 'parent2Date', label: 'Today’s Date', type: 'date', optional: true },
      ] },
      { title: 'Agreement', intro: 'Typing your names above and choosing “We Agree” counts as your signatures.', fields: [
        { name: 'agree', label: 'Have you read, and do you agree to, all the terms in the Participant and Parent Release?', type: 'radio', options: ['We Agree'], wide: true },
      ] },
    ]
    case 'flight': return [
      { title: 'Reaching You on Travel Day', intro: 'A cell phone we can reach on the day of travel, in case a flight changes or a connection runs late.', fields: [
        { name: 'travelMobile', label: 'Mobile Number for Travel Day', type: 'tel', wide: true },
      ] },
      { title: 'Connecting into Boston', fields: leg('in', `Is there a connecting flight into Logan Airport (BOS) on ${day(trip.departs)}?`) },
      { title: 'Connecting Home from Boston', fields: leg('out', `Is there a connecting flight out of Logan Airport (BOS) on ${day(trip.returns)}?`) },
      { title: 'Extending the Stay', intro: 'If you’d like to extend the trip or travel separately from the group flight, please tell us by March 15. If you are, share the dates, who the student will be with, and when they’ll join or leave the group.', fields: [
        { name: 'extending', label: `Are you extending the stay in Ireland before ${day(trip.departs)} or after ${day(trip.returns)}?`, type: 'radio', options: YES_NO, wide: true },
        { name: 'extendDetails', label: 'Details of the Extension', type: 'textarea', wide: true, showIf: { name: 'extending', value: 'Yes' } },
      ] },
    ]
    case 'passport': return [
      { title: 'Passport Details', intro: 'Please enter everything exactly as it’s printed on the passport.', fields: [
        { name: 'firstName', label: 'First Name', type: 'text' },
        { name: 'middleName', label: 'Middle Name', type: 'text', optional: true },
        { name: 'lastName', label: 'Last Name', type: 'text' },
        { name: 'dob', label: 'Date of Birth', type: 'date' },
        { name: 'sex', label: 'Sex (As on the Passport)', type: 'radio', options: ['Female', 'Male', 'X'], wide: true },
        { name: 'number', label: 'Passport Number', type: 'text' },
        { name: 'country', label: 'Issuing Country', type: 'text' },
        { name: 'nationality', label: 'Nationality', type: 'text' },
        { name: 'expiry', label: 'Expiration Date', type: 'date' },
      ] },
    ]
    case 'credit': return [
      { title: 'Credit Request', fields: [
        { name: 'wantsCredit', label: 'Do you wish to obtain credit for the Irish Life Experience?', type: 'radio', options: YES_NO, wide: true },
        { name: 'counselorName', label: 'Guidance Counselor’s Name', type: 'text', showIf: { name: 'wantsCredit', value: 'Yes' } },
        { name: 'counselorEmail', label: 'Guidance Counselor’s E-mail', type: 'email', showIf: { name: 'wantsCredit', value: 'Yes' } },
      ] },
    ]
  }
}

export const applies = (f: OnlineField, a: Record<string, string | undefined>) => !f.showIf || a[f.showIf.name] === f.showIf.value

/** Checks a submission. `problem` names the first question that needs attention. */
export function validateOnline(sections: OnlineSection[], raw: (name: string) => string): { answers: Record<string, string>; problem?: string } {
  const answers: Record<string, string> = {}
  let problem: string | undefined
  for (const f of sections.flatMap((s) => s.fields)) {
    if (!applies(f, answers)) continue
    const v = raw(f.name).replace(/\s+/g, ' ').trim().slice(0, f.type === 'textarea' ? 500 : 200)
    const bad = !v
      ? !f.optional
      : (f.options && !f.options.includes(v)) ||
        (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) ||
        (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(v)) ||
        (f.type === 'time' && !/^\d{2}:\d{2}$/.test(v))
    if (bad) problem ??= f.label
    else if (v) answers[f.name] = v
  }
  return { answers, problem }
}

/** 13:40 → 1:40 PM */
export function clock(t: string) {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** Passport details from the passport form, or from the older medical page for families who entered them there. */
export function passportOf(e: Enrollment) {
  const a = e.online?.passport?.answers
  if (a) return { name: [a.firstName, a.middleName, a.lastName].filter(Boolean).join(' '), expiry: a.expiry, number: a.number, country: a.country, nationality: a.nationality }
  return { name: e.medical?.passportName ?? '', expiry: e.medical?.passportExpiry ?? '', number: '', country: '', nationality: '' }
}

// ── Medical form ──

/** Every item on the medical form's history checklist. The text is also the key, so don't reword one that's in use. */
export const HISTORY = [
  // Heart and circulation
  'High Blood Pressure', 'Heart Disease', 'Heart Murmur', 'Irregular Heartbeat', 'Family History of Heart Attack', 'Circulation Problem',
  // Blood
  'Bleeding Disorder', 'Anemia/Sickle Cell Trait', 'Blood Clots/DVT',
  // Breathing and infection
  'Asthma', 'Chronic Cough', 'Sleep Apnea', 'Tuberculosis', 'Recent Exposure to TB', 'Positive TB Test', 'Active Hepatitis', 'History of Hepatitis', 'Mononucleosis (Mono)',
  // Neurological
  'Seizure Disorder', 'Seizure within the Year', 'Headaches', 'Concussion/Head Injury', 'Fainting/Dizziness', 'Sleepwalking', 'ADD/ADHD', 'Autism Spectrum/ASD', 'Dyslexia', 'Tourette’s',
  // Endocrine and metabolic
  'Diabetes', 'Hypoglycemia', 'Thyroid Problems',
  // Stomach and urinary
  'Stomach Ulcers', 'GERD/Acid Reflux', 'Bladder Infection', 'Kidney Problems',
  // Mental health and eating
  'Anxiety', 'Depression', 'Anorexia', 'Bulimia', 'Special Diet',
  // Bones and joints
  'Broken Bones', 'Neck Problems', 'Back Problems', 'Knee Problems',
  // Senses
  'Hearing Impairment', 'Vision Impairment',
  // Other
  'Cancer', 'Recent Surgery', 'Skin Problem', 'Heatstroke', 'Motion Sickness', 'PMS', 'Pregnancy', 'Medical Equipment or Devices',
]

export const historyYes = (m?: Medical) => HISTORY.filter((h) => m?.full?.history[h] === 'Yes')

/** Conditions for staff lists: the items answered Yes, then the family's own explanation. */
export const conditionsText = (m?: Medical) => [historyYes(m).join(', '), m?.conditions].filter(Boolean).join('. ')

/** The whole medical form is filled in and signed. */
export const medicalComplete = (e: Enrollment) => Boolean(e.medical?.consentTreatment && e.medical.emergency.length && e.medical.full)
