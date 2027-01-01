// Family dashboard ("portal") data model. One Trip per summer; one Enrollment
// per student on that trip. Everything a family sees is derived from these.

export type ItineraryDay = {
  date: string // YYYY-MM-DD
  base: string // home base that night, e.g. "Waterford"
  title: string
  details?: string
}

export type Contact = { name: string; role: string; phone?: string; email?: string }

// Souvenir guide shown to families. A flat list: an entry with `group` is a
// category heading; an entry with `name` (and optional `price`) is an item.
export type SouvenirEntry = { group?: string; name?: string; price?: string }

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
  souvenirs?: SouvenirEntry[] // optional guide: what to bring home and rough prices
  announcements: string // shown at the top of every dashboard on this trip (blank = none)
  forms: FormTemplate[] // blank ILE forms families download, fill in and upload back
  hiddenForms?: string[] // ids of built-in forms staff have removed
  /** Set once this trip's $1,000 due dates have been moved from March 1 to April 1 (store.ts). */
  secondPaymentApril?: boolean
  mailingAddress?: string // where families mail checks and original (notarized) forms
  /** Automatic payment reminder emails to parents. */
  reminders?: { enabled: boolean; daysBefore: number[] }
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
  /** Checklist item this form ticks once it's back (e.g. 'agreement', 'physician', 'permission'). */
  checklistKey?: string
  builtin?: string // file name in content/portal-forms/ for forms shipped with the site
}

export type UploadKind = 'form' | 'passport' | 'photo' | 'insurance' | 'eta' | 'other'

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
  /** The rest of ILE's medical form. Missing on records saved before the full form moved into the portal. */
  full?: MedicalFull
  updatedAt: string
  updatedBy: string
}

export type MedicalFull = {
  insurancePhone: string
  overseasCover: string // Yes / No
  bloodType?: string
  height?: string
  weight?: string
  immunizationsCurrent?: string // Yes / No
  canSwim?: string // Yes / No
  canBike?: string // Yes / No
  history: Record<string, string> // every condition on the form → Yes / No
  tetanus: string // YYYY-MM-DD
  counselingPast: string // Yes / No: in the past two years
  counselingNow: string // Yes / No
  counselingReason: string
  counselingHowLong: string
  counselorRelease: string // Yes / No: release of information arranged
  counselorName: string
  counselorClinic: string
  counselorPhone: string
  studentSignature: string // typed names
  parentSignature: string
  signedAt: string // ISO time
  signedBy: string // signed-in email
}

/** Forms completed on the portal itself (lib/portal/online.ts). */
export type OnlineFormId = 'release' | 'flight' | 'passport' | 'credit'
export type OnlineForm = {
  submittedAt: string // ISO time
  submittedBy: string // signed-in email
  answers: Record<string, string>
  /** Release only: the exact text that was signed. */
  terms?: { t: 'h' | 'p' | 'li'; text: string }[]
}

export type PaymentMethod = 'check' | 'card' | 'transfer' | 'scholarship' | 'other'

export type Payment = {
  id: string
  date: string // YYYY-MM-DD
  amount: number // cents
  method: PaymentMethod
  note?: string
  stripeSessionId?: string // set for online payments; keeps the webhook idempotent
  donationId?: string // set when a donation or scholarship is applied to this student
  fee?: number // cents: card processing fee paid on top (not counted toward the balance)
  stripePaymentIntent?: string // set for online payments; lets a later refund find the payment it came from
  stripeRefundId?: string // set on a refund or lost dispute, which is recorded as a negative payment
}

/** Something about an online payment that staff need to look at: a failed bank payment, a refund or a dispute. */
export type PaymentAlert = {
  id: string // Stripe's id for it (event, refund or dispute): keeps the webhook idempotent
  kind: 'failed' | 'refund' | 'dispute'
  at: string // ISO time
  amount?: number // cents
  note: string
  resolvedAt?: string
  resolvedBy?: string
}

/** A family telling the office they've mailed a check, so staff know to expect it. */
export type CheckNotice = {
  id: string
  amount: number // cents
  mailedOn: string // YYYY-MM-DD
  checkNumber?: string
  note?: string
  reportedAt: string // ISO time
  reportedBy: string // email
  receivedAt?: string // YYYY-MM-DD, once staff record it
  paymentId?: string
}

/** A change to one student's price: a scholarship, discount or donation lowers it; a charge raises it. */
export type PriceAdjustment = {
  id: string
  kind: 'scholarship' | 'discount' | 'donation' | 'charge'
  label: string // shown to the family, e.g. "Rotary Club scholarship"
  amount: number // cents, always positive; the kind says which way it goes
  at: string // ISO time
  by: string // staff email
}

export type Installment = { label: string; amount: number /* cents */; due: string /* YYYY-MM-DD */ }

export type ChecklistItem = { key: string; label: string; done: boolean; doneAt?: string; note?: string; staffOnly?: boolean }

export type Guardian = { name: string; email: string; phone?: string; relation?: string }

/** Everything from the applicant spreadsheet that isn't money, forms or medical. */
export type Profile = {
  program?: string // GI / ILE / IW / Junior Counselor
  irish?: string // the spreadsheet's "Irish" column
  middleName?: string
  sex?: string
  birthdate?: string // YYYY-MM-DD
  grade?: string
  shirt?: string
  school?: string
  street?: string
  city?: string
  state?: string
  zip?: string
  homePhone?: string
  studentPhone?: string
  livesWith?: string
  canBike?: string // Yes / No
  inboundConnecting?: string // Yes / No
  outboundConnecting?: string // Yes / No
  extension?: string // Extension in Ireland: Yes / No
  funFact?: string
}

/** A donation or scholarship gift (the spreadsheet's Donations tab). */
export type Donation = {
  id: string
  date?: string // YYYY-MM-DD
  firstName?: string
  lastName?: string
  organization?: string // "Who / Program"
  address?: string
  email?: string
  phone?: string
  amount: number // cents
  note?: string
  /** Student the gift is applied to; recorded as a scholarship payment on their account. */
  enrollmentId?: string
  paymentId?: string
}

export type Enrollment = {
  id: string
  tripId: string
  student: { firstName: string; lastName: string; email?: string }
  guardians: Guardian[]
  price: number // cents, what this student owes in total: basePrice with adjustments applied
  /** The program price before adjustments (missing on records with none yet: then it equals price). */
  basePrice?: number
  adjustments?: PriceAdjustment[]
  schedule: Installment[]
  payments: Payment[]
  checklist: ChecklistItem[]
  connectingFrom?: string // e.g. "Chicago (ORD) → Boston"; blank if flying from Logan
  roommateNotes?: string // anything personal to show the family (room, dietary note acknowledged…)
  uploads?: Upload[]
  medical?: Medical
  online?: Partial<Record<OnlineFormId, OnlineForm>>
  /** Applicants are tracked but can't sign in; accepted students (the default) can; withdrawn ones can't, but their records are kept. */
  status?: 'applicant' | 'accepted' | 'withdrawn' | 'declined'
  profile?: Profile
  /** The full application as submitted on the website (answers keyed by form field name). */
  application?: { submittedAt: string; answers: Record<string, string>; editedAt?: string; editedBy?: string /* staff who last corrected it */ }
  /** Staff decision on a website application. */
  review?: { decision: 'approved' | 'declined'; at: string; by: string }
  staffNotes?: string // internal; never shown to the family
  statusChangedAt?: string
  /** When the acceptance & welcome email last went out. */
  welcomeSentAt?: string
  /** Checks the family says are in the mail. */
  checkNotices?: CheckNotice[]
  /** Payment reminders: no automatic reminders for this family (e.g. a special arrangement). */
  remindersPaused?: boolean
  /** Payment reminders sent: "<due>|<installment>|<days before>" → ISO time sent. */
  remindersSent?: Record<string, string>
  /** Mail-in forms: formId → date the office received the signed original. */
  originals?: Record<string, string>
  /** Failed bank payments, refunds and disputes reported by Stripe. */
  paymentAlerts?: PaymentAlert[]
  /** Adventure Passport: this student's stamps, Graduate status and whether staff have unlocked it. */
  passport?: Passport
  createdAt: string
}

// ── Adventure Passport (Stage 1) ──
//
// A digital passport students collect stamps in while they travel in Ireland. The
// catalog (seasons and destinations) is shared, like a Trip; each student's own
// passport state (their earned stamps, whether staff have unlocked it, and the
// Graduate stamp) lives on their Enrollment, so it is encrypted in the same private
// per-student row as their medical and document records.

/** A stamp's kind. 'destination' stamps are scanned on-site; 'workshop' and 'class' are awarded by staff; 'finale' is the single ILE Graduate stamp. */
export type StampCategory = 'destination' | 'workshop' | 'class' | 'finale'

/** One stamp in the catalog: a place to visit or an activity to complete. Reused across seasons. */
export type Destination = {
  id: string
  name: string
  category: StampCategory
  /** Sort order within its category on the staff catalog. */
  order: number
  /** Short placeholder stamp art: an emoji or one or two letters shown in the stamp emblem. */
  art?: string
  /** Brand color token for the stamp emblem: 'green' | 'forest' | 'blue' | 'sea' | 'plum'. */
  tone?: string
  /** One-line description shown under the stamp. */
  blurb?: string
  /** Retired stamps are kept for students who already earned them but are not offered in new seasons. */
  retired?: boolean
}

/** A summer's passport: its name, year, and the ordered list of destinations it includes. */
export type Season = {
  id: string
  name: string // e.g. "Irish Life Experience 2027 Adventure Passport"
  year: number
  tripId?: string // the Trip this season's passport belongs to
  /** Destination ids in the order they appear in the passport. */
  destinationIds: string[]
  createdAt: string
  updatedAt: string
}

/** A stamp a student has earned: which destination, when, and how it was awarded. */
export type EarnedStamp = {
  destinationId: string
  at: string // ISO time
  /** 'scan' when the student scanned the on-site QR code; 'staff' when a staff member awarded it by hand. */
  how: 'scan' | 'staff'
  by?: string // staff email, for 'staff' awards
}

/** The three marks a student must meet before the ILE Graduate stamp can be awarded. */
export type GraduateMarks = { conduct: boolean; engagement: boolean; attendance: boolean }

/** The ILE Graduate stamp: the three marks, and whether it has been awarded. */
export type PassportGraduate = {
  marks: GraduateMarks
  awarded: boolean
  awardedAt?: string
  awardedBy?: string // staff email
}

/**
 * One student's passport. Private to that student and their family, and only visible to them once
 * staff unlock it on arrival in Ireland (see unlockedAt). Staff see it at any time, ungated.
 */
export type Passport = {
  seasonId: string
  /** The per-student release switch. Absent or empty means locked: the family cannot open the passport yet. Staff set it on arrival. */
  unlockedAt?: string // ISO time
  unlockedBy?: string // staff email who unlocked it
  stamps: EarnedStamp[]
  graduate: PassportGraduate
}

export type LoginToken = { hash: string; email: string; exp: number; scope?: 'family' | 'staff-setup' | 'staff-mfa' }

/** A family's emailed 6-digit sign-in code (only ever one per email). */
export type LoginCode = { email: string; hash: string; exp: number; tries: number }

/** Someone allowed into /staff/. No passwordHash yet means they haven't created their password. */
export type StaffAccount = {
  email: string
  name?: string
  /** Owners (everyone in PORTAL_ADMINS, plus anyone an owner promotes) can manage staff logins and permanently delete students. */
  role?: 'owner' | 'staff'
  passwordHash?: string
  passwordChangedAt?: number
  /** Authenticator-app secret (base32). The whole record is encrypted in the database. */
  totpSecret?: string
  /** The last 30-second step accepted, so one code can't be used twice. */
  totpLastStep?: number
  /** SHA-256 hashes of unused recovery codes. */
  recoveryHashes?: string[]
  addedAt: string
  addedBy: string
  lastSignIn?: string
}

export type CampaignTrigger =
  | { type: 'date'; date: string } // YYYY-MM-DD
  | { type: 'beforeDeparture'; days: number }
  | { type: 'afterReturn'; days: number }
  | { type: 'afterAcceptance'; days: number }

export type CampaignAudience = 'all' | 'missing_docs' | 'missing_forms' | 'missing_medical' | 'missing_passport' | 'balance_owing' | 'paid_in_full'

/** A scheduled email to accepted families (e.g. "Passport check, 120 days before departure, to families without a passport on file"). */
export type Campaign = {
  id: string
  name: string
  enabled: boolean
  trigger: CampaignTrigger
  audience: CampaignAudience
  includeStudents: boolean
  subject: string
  body: string // plain text with {{merge fields}}
  sent: Record<string, string> // enrollmentId → ISO time
  createdAt: string
  updatedAt: string
}

export type PortalData = {
  trips: Trip[]
  enrollments: Enrollment[]
  staff?: StaffAccount[]
  donations?: Donation[]
  campaigns?: Campaign[]
  /** Adventure Passport catalog: the stamps (destinations and activities) and the seasons that group them. */
  destinations?: Destination[]
  seasons?: Season[]
  /** A spreadsheet upload waiting for Staff to confirm. */
  pendingImport?: PendingImport
}

export type PendingImport = { id: string; fileName: string; createdAt: string; by: string; enrollments: Enrollment[]; donations: Donation[]; skipped: string[] }
