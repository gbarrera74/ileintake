import { NextRequest, NextResponse } from 'next/server'
import { sessionEmail, stepUpOk, stepUpHref } from '@/lib/portal/session'
import { portalUrl } from '@/lib/portal/url'
import { read, isoToday, statusOf } from '@/lib/portal/store'
import { studentRow } from '@/lib/portal/overview'
import { conditionsText, passportOf } from '@/lib/portal/online'
import { audit } from '@/lib/portal/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const usd = (c: number) => (c / 100).toFixed(2)
const csv = (rows: (string | number | undefined)[][]) =>
  rows.map((r) => r.map((v) => {
    let s = String(v ?? '')
    if (/^[=+\-@]/.test(s)) s = `'${s}` // stop spreadsheet formulas
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }).join(',')).join('\r\n')

// Staff-only spreadsheet downloads: students (money + status), payments, and the
// travel roster (emergency contacts and medical alerts for Staff on the trip).
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const email = await sessionEmail('staff')
  if (!email) return new NextResponse('Not found', { status: 404 })
  const { kind } = await params
  // The travel roster and the applicant spreadsheet carry medical details and passport names.
  if ((kind === 'roster' || kind === 'tracker') && !(await stepUpOk())) {
    await audit(email, 'export held back: Authenticator check needed', undefined, kind)
    return NextResponse.redirect(portalUrl(stepUpHref(req.nextUrl.pathname), req.url), 303)
  }
  const data = await read()
  const trip = data.trips[0]
  const rows = data.enrollments.map((e) => studentRow(e, data.trips.find((t) => t.id === e.tripId) ?? trip)).sort((a, b) => a.sortName.localeCompare(b.sortName))

  let table: (string | number | undefined)[][]
  if (kind === 'students') {
    table = [['Status', 'Last Name', 'First Name', 'Guardian 1', 'Guardian 1 E-mail', 'Guardian 2', 'Guardian 2 E-mail', 'Student E-mail', 'Price', 'Paid', 'Balance', 'Past Due', 'Next Due Date', 'Next Amount', 'Documents', 'Missing Documents', 'Medical Info', 'Checklist'],
      ...rows.map((r) => [({ applicant: 'Applicant', accepted: 'Accepted', withdrawn: 'Withdrawn', declined: 'Not Accepted' } as const)[r.status], r.e.student.lastName, r.e.student.firstName, r.guardians[0]?.name, r.guardians[0]?.email, r.guardians[1]?.name, r.guardians[1]?.email, r.e.student.email,
        usd(r.price), usd(r.paid), usd(r.balance), usd(r.overdueAmount), r.next?.due, r.next ? usd(r.next.remaining) : '', `${r.docsDone}/${r.docs.length}`, r.docsMissing.join('; '), r.medicalDone ? 'Yes' : 'No', `${r.checklistDone}/${r.checklistTotal}`])]
  } else if (kind === 'tracker') {
    // Same columns, in the same order, as the office's applicant spreadsheet.
    const mdy = (iso?: string) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${Number(m)}/${Number(d)}/${y}` }
    const done = (r: (typeof rows)[number], key: string) => { const c = r.e.checklist.find((x) => x.key === key); return c?.done ? (c.doneAt ? mdy(c.doneAt) : 'Yes') : '' }
    const maxPays = Math.max(4, ...rows.map((r) => r.e.payments.length))
    const STATUS: Record<string, string> = { applicant: 'Applicant', accepted: 'Accepted', withdrawn: 'Withdrawn', declined: 'Not Accepted' }
    table = [['GI/ILE/IW', 'First Name', 'Irish', 'Middle Name', 'Last Name', 'Sex', 'Birthdate', 'Age', 'Grade', 'Address', 'City', 'State', 'Zip', 'Home Phone', 'Cell Phone', 'E-mail', 'Shirt Size', 'School Name',
      "Mother's Name", "Mother's Cell Phone", "Mother's E-mail", "Father's Name", "Father's Cell Phone", "Father's E-mail", 'Lives With',
      'Student Application Received', 'Parent Application Received', 'Teacher Recommendation Received', 'Counselor Recommendation Received', 'Transcript Received', 'Acceptance Packet Sent', 'Handbook Sent',
      'Flight Information Received', 'Inbound Connecting Flight', 'Outbound Connecting Flight', 'Extension in Ireland', 'Medical Information Received', 'Participant/Parent Received', 'Passport',
      'Permission to Travel Received', "Physician's Forms Received", 'One Picture Received', 'Medical Deposit', 'Medical Insurance Card Received', 'Can You Ride a Bike?', 'Outstanding Reminder',
      ...Array.from({ length: maxPays }, (_, i) => `Payment ${i + 1}`), 'Paid in Full', 'Status', 'Balance', 'Notes', 'Staff Notes'],
      ...[...rows].sort((a, b) => ['accepted', 'applicant', 'withdrawn', 'declined'].indexOf(statusOf(a.e)) - ['accepted', 'applicant', 'withdrawn', 'declined'].indexOf(statusOf(b.e)) || a.sortName.localeCompare(b.sortName)).map((r) => {
        const p = r.e.profile ?? {}, m = r.e.medical
        const mom = r.e.guardians.find((g) => /mother|mom/i.test(g.relation ?? '')) ?? r.e.guardians[0]
        const dad = r.e.guardians.find((g) => /father|dad/i.test(g.relation ?? '')) ?? r.e.guardians.find((g) => g !== mom)
        const med = done(r, 'medical') && [conditionsText(m), m?.medications?.replace(/\n/g, '; ')].filter((x) => x && !/^\s*(none|n\/a|no)\.?\s*$/i.test(x)).join(' / ')
        return [p.program, r.e.student.firstName, p.irish, p.middleName, r.e.student.lastName, p.sex, mdy(p.birthdate), r.age, p.grade, p.street, p.city, p.state, p.zip, p.homePhone, p.studentPhone, r.e.student.email, p.shirt, p.school,
          mom?.name, mom?.phone, mom?.email, dad?.name, dad?.phone, dad?.email, p.livesWith,
          done(r, 'application'), done(r, 'parentApp'), done(r, 'teacherRec'), done(r, 'counselorRec'), done(r, 'transcript'), done(r, 'acceptance'), done(r, 'handbook'),
          done(r, 'flight'), p.inboundConnecting, p.outboundConnecting, p.extension, med ? `Yes/${med}` : done(r, 'medical'), done(r, 'agreement'), done(r, 'passport'),
          done(r, 'permission'), done(r, 'physician'), done(r, 'photo'), done(r, 'medicalDeposit'), done(r, 'insurance'), p.canBike, done(r, 'reminder'),
          ...Array.from({ length: maxPays }, (_, i) => { const x = r.e.payments[i]; return x ? `${usd(x.amount)}${x.method === 'scholarship' ? ' (Scholarship)' : ''}` : '' }),
          r.balance === 0 && r.price > 0 ? 'Yes' : '', STATUS[statusOf(r.e)], usd(r.balance), p.funFact, r.e.staffNotes]
      })]
  } else if (kind === 'donations') {
    const nameOf = (id?: string) => { const e = data.enrollments.find((x) => x.id === id); return e ? `${e.student.firstName} ${e.student.lastName}` : '' }
    table = [['Date', 'First Name', 'Last Name', 'Who/Program', 'Address', 'E-mail', 'Phone', 'Amount', 'Applied to Student', 'Note'],
      ...(data.donations ?? []).map((d) => [d.date, d.firstName, d.lastName, d.organization, d.address, d.email, d.phone, usd(d.amount), nameOf(d.enrollmentId), d.note])]
  } else if (kind === 'payments') {
    table = [['Date', 'Last Name', 'First Name', 'Method', 'Note', 'Amount', 'Card Fee'],
      ...data.enrollments.flatMap((e) => e.payments.map((p) => [p.date, e.student.lastName, e.student.firstName, p.method, p.note, usd(p.amount), p.fee ? usd(p.fee) : ''])).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]
  } else if (kind === 'roster') {
    table = [['Last Name', 'First Name', 'Passport Name', 'Passport Number', 'Issuing Country', 'Nationality', 'Passport Expires', 'Allergies', 'Medications', 'Conditions', 'Dietary', 'Emergency Contact 1', 'Phone 1', 'Emergency Contact 2', 'Phone 2', 'Doctor', 'Doctor Phone', 'Insurance', 'Policy', 'Treatment Consent', 'Connecting Flight'],
      ...rows.filter((r) => r.active).map((r) => { const m = r.e.medical, pp = passportOf(r.e); return [r.e.student.lastName, r.e.student.firstName, pp.name, pp.number, pp.country, pp.nationality, pp.expiry, m?.allergies, m?.medications?.replace(/\n/g, '; '), conditionsText(m), m?.dietary,
        m?.emergency[0] ? `${m.emergency[0].name} (${m.emergency[0].relation})` : '', m?.emergency[0]?.phone, m?.emergency[1] ? `${m.emergency[1].name} (${m.emergency[1].relation})` : '', m?.emergency[1]?.phone,
        m?.doctorName, m?.doctorPhone, m?.insuranceProvider, m?.insurancePolicy, m ? (m.consentTreatment ? 'Yes' : 'No') : '', r.e.connectingFrom] })]
  } else {
    return new NextResponse('Not found', { status: 404 })
  }

  await audit(email, 'downloaded export', undefined, kind)
  return new NextResponse('﻿' + csv(table), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ile-${kind}-${isoToday()}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
