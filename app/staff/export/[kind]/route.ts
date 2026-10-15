import { NextRequest, NextResponse } from 'next/server'
import { sessionEmail } from '@/lib/portal/session'
import { read, isoToday } from '@/lib/portal/store'
import { studentRow } from '@/lib/portal/overview'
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
// travel roster (emergency contacts and medical alerts for staff on the trip).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const email = await sessionEmail('staff')
  if (!email) return new NextResponse('Not found', { status: 404 })
  const { kind } = await params
  const data = await read()
  const trip = data.trips[0]
  const rows = data.enrollments.map((e) => studentRow(e, data.trips.find((t) => t.id === e.tripId) ?? trip)).sort((a, b) => a.sortName.localeCompare(b.sortName))

  let table: (string | number | undefined)[][]
  if (kind === 'students') {
    table = [['Status', 'Last name', 'First name', 'Guardian 1', 'Guardian 1 email', 'Guardian 2', 'Guardian 2 email', 'Student email', 'Price', 'Paid', 'Balance', 'Past due', 'Next due date', 'Next amount', 'Documents', 'Missing documents', 'Medical info', 'Checklist'],
      ...rows.map((r) => [r.active ? 'Accepted' : 'Withdrawn', r.e.student.lastName, r.e.student.firstName, r.guardians[0]?.name, r.guardians[0]?.email, r.guardians[1]?.name, r.guardians[1]?.email, r.e.student.email,
        usd(r.price), usd(r.paid), usd(r.balance), usd(r.overdueAmount), r.next?.due, r.next ? usd(r.next.remaining) : '', `${r.docsDone}/${r.docs.length}`, r.docsMissing.join('; '), r.medicalDone ? 'Yes' : 'No', `${r.checklistDone}/${r.checklistTotal}`])]
  } else if (kind === 'payments') {
    table = [['Date', 'Last name', 'First name', 'Method', 'Note', 'Amount'],
      ...data.enrollments.flatMap((e) => e.payments.map((p) => [p.date, e.student.lastName, e.student.firstName, p.method, p.note, usd(p.amount)])).sort((a, b) => String(a[0]).localeCompare(String(b[0])))]
  } else if (kind === 'roster') {
    table = [['Last name', 'First name', 'Passport name', 'Passport expires', 'Allergies', 'Medications', 'Conditions', 'Dietary', 'Emergency contact 1', 'Phone 1', 'Emergency contact 2', 'Phone 2', 'Doctor', 'Doctor phone', 'Insurance', 'Policy', 'Treatment consent', 'Connecting flight'],
      ...rows.filter((r) => r.active).map((r) => { const m = r.e.medical; return [r.e.student.lastName, r.e.student.firstName, m?.passportName, m?.passportExpiry, m?.allergies, m?.medications?.replace(/\n/g, '; '), m?.conditions, m?.dietary,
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
