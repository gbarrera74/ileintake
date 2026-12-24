// The ILE application form, cloned field-for-field from the old site's
// "ILE Application" (irishlifeexperience.com/apply/). Shared by the form
// (components/ApplicationForm.tsx) and its handler (app/api/apply/route.ts),
// so the browser and the server validate the same rules.

export type FieldType = 'text' | 'email' | 'tel' | 'date' | 'select' | 'radio' | 'checkbox' | 'textarea'

export type Field = {
  name: string
  label: string
  type: FieldType
  required?: boolean
  placeholder?: string
  options?: string[]
  /** Grid span out of 6 on desktop: 6 = full row, 3 = half, 2 = third. */
  span?: 2 | 3 | 4 | 6
  autoComplete?: string
  /** HubSpot contact property this field maps to, when it has one. */
  hubspot?: string
  max?: number
}

export type Section = {
  title: string
  intro?: string
  /** Rough time to complete, shown on the step header before it opens. */
  minutes: number
  fields: Field[]
}

const ESSAY = 2000

// Six short steps instead of one long page: the form shows one step at a time
// and unfolds the next as each is finished. Order here is also the order of
// the emailed application.
export const SECTIONS: Section[] = [
  {
    title: 'About You',
    intro: 'Please enter your name exactly as it appears on your passport.',
    minutes: 2,
    fields: [
      { name: 'firstName', label: 'First Name', type: 'text', required: true, span: 2, autoComplete: 'given-name', hubspot: 'firstname' },
      { name: 'middleName', label: 'Middle Name', type: 'text', span: 2, autoComplete: 'additional-name' },
      { name: 'lastName', label: 'Last Name', type: 'text', required: true, span: 2, autoComplete: 'family-name', hubspot: 'lastname' },
      { name: 'gender', label: 'Gender', type: 'radio', required: true, options: ['Female', 'Male'], span: 2 },
      { name: 'dateOfBirth', label: 'Date of Birth', type: 'date', required: true, span: 2, autoComplete: 'bday' },
      { name: 'ageByJune', label: 'Age by June', type: 'select', required: true, options: ['13', '14', '15', '16', '17', '18'], span: 2 },
      { name: 'currentGrade', label: 'Current Grade', type: 'select', required: true, options: ['8', '9', '10', '11', '12'], span: 2 },
      { name: 'school', label: 'What school do you attend?', type: 'text', required: true, span: 6 },
    ],
  },
  {
    title: 'How to Reach You',
    minutes: 1,
    fields: [
      { name: 'address', label: 'Address', type: 'text', required: true, span: 4, autoComplete: 'street-address', hubspot: 'address' },
      { name: 'city', label: 'City', type: 'text', required: true, span: 2, autoComplete: 'address-level2', hubspot: 'city' },
      { name: 'state', label: 'State', type: 'text', required: true, span: 2, autoComplete: 'address-level1', hubspot: 'state' },
      { name: 'zip', label: 'Zip', type: 'text', required: true, span: 2, autoComplete: 'postal-code', hubspot: 'zip' },
      { name: 'cellPhone', label: 'Cell Phone', type: 'tel', required: true, span: 2, autoComplete: 'tel', hubspot: 'phone' },
      { name: 'email', label: 'E-mail', type: 'email', required: true, span: 6, autoComplete: 'email', hubspot: 'email' },
    ],
  },
  {
    title: 'Parents and Guardians',
    intro: 'Guardian #2 is optional.',
    minutes: 2,
    fields: [
      { name: 'custody', label: 'Custody', type: 'text', required: true, placeholder: 'I primarily live with (mother, father, both, or other)', span: 6 },
      { name: 'guardian1FirstName', label: 'Guardian #1 First Name', type: 'text', required: true, span: 3 },
      { name: 'guardian1LastName', label: 'Guardian #1 Last Name', type: 'text', required: true, span: 3 },
      { name: 'guardian1Phone', label: 'Guardian #1 Cell Phone', type: 'tel', required: true, span: 3 },
      { name: 'guardian1Email', label: 'Guardian #1 E-mail', type: 'email', required: true, span: 3 },
      { name: 'guardian1Occupation', label: 'Guardian #1 Occupation and Employer', type: 'text', span: 6 },
      { name: 'guardian2FirstName', label: 'Guardian #2 First Name', type: 'text', span: 3 },
      { name: 'guardian2LastName', label: 'Guardian #2 Last Name', type: 'text', span: 3 },
      { name: 'guardian2Phone', label: 'Guardian #2 Cell Phone', type: 'tel', span: 3 },
      { name: 'guardian2Email', label: 'Guardian #2 E-mail', type: 'email', span: 3 },
      { name: 'guardian2Occupation', label: 'Guardian #2 Occupation and Employer', type: 'text', span: 6 },
    ],
  },
  {
    title: 'Why ILE?',
    intro: 'There are no wrong answers — we simply want to get to know you. A few honest sentences per question is plenty.',
    minutes: 6,
    fields: [
      { name: 'whyIle', label: 'Why do you want to participate in the Irish Life Experience?', type: 'textarea', required: true, max: ESSAY },
      { name: 'traveledAbroad', label: 'Have you ever traveled or lived abroad? If so, please elaborate.', type: 'textarea', required: true, max: ESSAY },
      { name: 'adjusting', label: 'What experiences have you had adjusting to new people, places, and situations?', type: 'textarea', required: true, max: ESSAY },
      { name: 'strongestTrait', label: 'What is your strongest personality trait? Explain.', type: 'textarea', required: true, max: ESSAY },
      { name: 'weakestTrait', label: 'What is your weakest personality trait? Explain.', type: 'textarea', required: true, max: ESSAY },
    ],
  },
  {
    title: 'Your Life and Interests',
    intro: 'Almost there — the last of the written answers.',
    minutes: 6,
    fields: [
      { name: 'favoriteSubjects', label: 'What school subjects do you enjoy most? Why?', type: 'textarea', required: true, max: ESSAY },
      { name: 'interests', label: 'Interests/Hobbies', type: 'textarea', required: true, placeholder: 'Describe your interests and hobbies. List organizations and/or teams you belong to, sports in which you participate, instruments you play, etc.', max: ESSAY },
      { name: 'familyLife', label: 'Family/Home Life', type: 'textarea', required: true, placeholder: "Briefly describe your family and home life (parents' work and interests, siblings' ages and interests, etc.).", max: ESSAY },
      { name: 'lookingForward', label: 'What are you looking forward to the most about being in Ireland?', type: 'textarea', required: true, max: ESSAY },
      { name: 'leastLookingForward', label: 'What are you least looking forward to about being in Ireland?', type: 'textarea', required: true, max: ESSAY },
      { name: 'funFacts', label: 'What are two unusual fun facts about yourself?', type: 'textarea', max: ESSAY },
    ],
  },
  {
    title: 'Final Details',
    intro: 'We’ll contact your teacher and guidance counselor for their written recommendations.',
    minutes: 2,
    fields: [
      { name: 'diet', label: 'Specific Diet', type: 'checkbox', options: ['Gluten', 'Lactose Intolerant', 'Vegan', 'Vegetarian', 'Other'], span: 6 },
      { name: 'tshirtSize', label: 'T-Shirt Size', type: 'radio', required: true, options: ['X-Small', 'Small', 'Medium', 'Large', 'X-Large', 'XX-Large', 'XXX-Large'], span: 6 },
      { name: 'rideBike', label: 'Can you ride a bike?', type: 'radio', required: true, options: ['Yes', 'No'], span: 3 },
      { name: 'heardAbout', label: 'How did you hear about the Irish Life Experience?', type: 'text', required: true, span: 3 },
      { name: 'teacherFirstName', label: 'Teacher First Name', type: 'text', span: 2 },
      { name: 'teacherLastName', label: 'Teacher Last Name', type: 'text', span: 2 },
      { name: 'teacherEmail', label: 'Teacher E-mail', type: 'email', span: 2 },
      { name: 'counselorFirstName', label: 'Guidance Counselor First Name', type: 'text', span: 2 },
      { name: 'counselorLastName', label: 'Guidance Counselor Last Name', type: 'text', span: 2 },
      { name: 'counselorEmail', label: 'Guidance Counselor E-mail', type: 'email', span: 2 },
    ],
  },
]

export const FIELDS: Field[] = SECTIONS.flatMap((s) => s.fields)

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export type Answers = Record<string, string>

/** One answer, normalised, and whether it's acceptable for its field. */
function check(f: Field, v: unknown): { value: string; ok: boolean } {
  const s = (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '').trim().slice(0, f.max ?? 300)
  if (!s) return { value: s, ok: !f.required }
  if (f.type === 'email' && !EMAIL.test(s)) return { value: s, ok: false }
  if (f.options && f.type !== 'checkbox' && !f.options.includes(s)) return { value: s, ok: false }
  if (f.type === 'checkbox' && s.split(', ').some((x) => !f.options!.includes(x))) return { value: s, ok: false }
  if (f.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(s)) return { value: s, ok: false }
  return { value: s, ok: true }
}

/** Normalise and validate raw input. Returns cleaned answers or the names of invalid fields. */
export function validate(raw: Record<string, unknown>): { ok: true; answers: Answers } | { ok: false; invalid: string[] } {
  const answers: Answers = {}
  const invalid: string[] = []
  for (const f of FIELDS) {
    const { value, ok } = check(f, raw[f.name])
    if (!ok) invalid.push(f.name)
    else if (value) answers[f.name] = value
  }
  return invalid.length ? { ok: false, invalid } : { ok: true, answers }
}

/**
 * Staff corrections to a saved application. Only answers that changed are checked, so an
 * older application with a gap or an out-of-date choice can still have its other answers fixed.
 */
export function validateEdit(before: Answers, raw: Record<string, unknown>): { ok: true; answers: Answers; changed: Field[] } | { ok: false; invalid: Field[] } {
  const answers: Answers = { ...before }
  const invalid: Field[] = []
  const changed: Field[] = []
  // Browsers send line breaks as CRLF; that alone isn't an edit.
  const tidy = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n') : v)
  for (const f of FIELDS) {
    const v = tidy(raw[f.name])
    const asText = (Array.isArray(v) ? v.join(', ') : typeof v === 'string' ? v : '').trim()
    if (asText === String(tidy(before[f.name] ?? '')).trim()) continue
    const { value, ok } = check(f, v)
    if (!ok) { invalid.push(f); continue }
    if (value) answers[f.name] = value
    else delete answers[f.name]
    changed.push(f)
  }
  return invalid.length ? { ok: false, invalid } : { ok: true, answers, changed }
}
