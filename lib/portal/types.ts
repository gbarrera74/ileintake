// Family dashboard ("portal") data model. One Trip per summer; one Enrollment
// per student on that trip. Everything a family sees is derived from these.

export type ItineraryDay = {
  date: string // YYYY-MM-DD
  base: string // home base that night, e.g. "Waterford"
  title: string
  details?: string
}

export type Contact = { name: string; role: string; phone?: string; email?: string }

export type Trip = {
  id: string
  name: string // e.g. "Irish Life Experience 2027"
  departs: string // YYYY-MM-DD
  returns: string // YYYY-MM-DD
  outboundFlight: string // free text shown to families
  returnFlight: string
  itinerary: ItineraryDay[]
  packing: string[]
  contacts: Contact[]
  importantDates: { date: string; label: string }[]
  announcements: string // shown at the top of every dashboard on this trip (blank = none)
  forms: FormTemplate[] // blank ILE forms families download, fill in and upload back
  hiddenForms?: string[] // ids of built-in forms staff have removed
  mailingAddress?: string // where families mail checks and original (notarized) forms
}

/** A blank form staff upload once per trip (e.g. Medical Consent, Code of Conduct). */
export type FormTemplate = {
  id: string
  title: string
  description?: string
  fileName: string // original name, used for the download
  mime: string
  required: boolean
  /** How families return it: upload a scan (default) or mail the signed original to the ILE office. */
  returnBy?: 'upload' | 'mail'
  /** Mail-in forms only: must be signed in front of a notary. */
  notarize?: boolean
  builtin?: string // file name in content/portal-forms/ for forms shipped with the site
}

export type UploadKind = 'form' | 'passport' | 'photo' | 'insurance' | 'other'

/** A file a family uploaded. Stored privately under PORTAL_DATA_DIR/uploads/<enrollmentId>/<id>. */
export type Upload = {
  id: string
  kind: UploadKind
  formId?: string // for kind 'form': which FormTemplate this completes
  fileName: string
  mime: string
  size: number
  uploadedAt: string // ISO timestamp
  uploadedBy: string // email
}

export type Medical = {
  allergies: string
  medications: string // name, dose and schedule, one per line
  conditions: string
  dietary: string
  otherNotes: string
  doctorName: string
  doctorPhone: string
  insuranceProvider: string
  insurancePolicy: string
  emergency: { name: string; relation: string; phone: string }[]
  passportName: string // exactly as printed
  passportExpiry: string // YYYY-MM-DD
  consentTreatment: boolean
  updatedAt: string
  updatedBy: string
}

export type PaymentMethod = 'check' | 'card' | 'transfer' | 'other'

export type Payment = {
  id: string
  date: string // YYYY-MM-DD
  amount: number // cents
  method: PaymentMethod
  note?: string
  stripeSessionId?: string // set for online payments; keeps the webhook idempotent
}

export type Installment = { label: string; amount: number /* cents */; due: string /* YYYY-MM-DD */ }

export type ChecklistItem = { key: string; label: string; done: boolean; doneAt?: string; note?: string }

export type Enrollment = {
  id: string
  tripId: string
  student: { firstName: string; lastName: string; email?: string }
  guardians: { name: string; email: string }[]
  price: number // cents, total program price for this student
  schedule: Installment[]
  payments: Payment[]
  checklist: ChecklistItem[]
  connectingFrom?: string // e.g. "Chicago (ORD) → Boston"; blank if flying from Logan
  roommateNotes?: string // anything personal to show the family (room, dietary note acknowledged…)
  uploads?: Upload[]
  medical?: Medical
  /** Accepted students (the default) can use the dashboard. Withdrawn ones can't sign in, but their records are kept. */
  status?: 'accepted' | 'withdrawn'
  statusChangedAt?: string
  /** When the acceptance & welcome email last went out. */
  welcomeSentAt?: string
  /** Mail-in forms: formId → date the office received the signed original. */
  originals?: Record<string, string>
  createdAt: string
}

export type LoginToken = { hash: string; email: string; exp: number; scope?: "family" | "staff" }

export type PortalData = {
  trips: Trip[]
  enrollments: Enrollment[]
  tokens: LoginToken[]
}
