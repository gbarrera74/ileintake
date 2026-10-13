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
  createdAt: string
}

export type LoginToken = { hash: string; email: string; exp: number }

export type PortalData = {
  trips: Trip[]
  enrollments: Enrollment[]
  tokens: LoginToken[]
}
