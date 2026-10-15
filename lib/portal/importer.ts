import 'server-only'
import { DEFAULT_CHECKLIST, defaultSchedule, newId } from './store'
import { normEmail } from './session'
import type { Sheet } from './xlsx'
import type { Donation, Enrollment, Guardian, Profile } from './types'

// Turns the office's applicant workbook (the "ILE Applicants" spreadsheet) into
// students and donations. Columns are matched by their heading, so extra,
// missing or reordered columns are fine. Tabs: the applicants tab, "Canceled"
// (imported as withdrawn) and "Donations". Nominations and Reunion are skipped.

const key = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '')

const PROFILE_COLS: Record<string, keyof Profile> = {
  giileiw: 'program', program: 'program', irish: 'irish', middlename: 'middleName', sex: 'sex', grade: 'grade',
  shirtsize: 'shirt', schoolname: 'school', school: 'school', address: 'street', city: 'city', state: 'state', zip: 'zip',
  homephone: 'homePhone', cellphone: 'studentPhone', liveswith: 'livesWith', canyourideabike: 'canBike',
  inboundconnectingflight: 'inboundConnecting', outboundconnectingflight: 'outboundConnecting', extensioninireland: 'extension',
  notes: 'funFact', funfact: 'funFact',
}

const CHECK_COLS: Record<string, string> = {
  studentapplicationreceived: 'application', parentapplicationreceived: 'parentApp',
  teacherrecommendationreceived: 'teacherRec', counselorrecommendationreceived: 'counselorRec',
  transcriptreceived: 'transcript', acceptancepacketsent: 'acceptance', handbooksent: 'handbook',
  flightinformationreceived: 'flight', medicalinformationreceived: 'medical',
  participantparentreceived: 'agreement', participantparentagreementreceived: 'agreement',
  passport: 'passport', passportreceived: 'passport', permissiontotravelreceived: 'permission',
  physiciansformsreceived: 'physician', onepicturereceived: 'photo', threepicturesreceived: 'photo', picturereceived: 'photo',
  medicaldeposit: 'medicalDeposit', medicalinsurancecardreceived: 'insurance',
  outstandingreminder: 'reminder', oustandingreminder: 'reminder',
}

/** Excel stores dates as day counts from 1899-12-30. */
function excelDate(v: string): string | undefined {
  if (/^\d{4,5}(\.\d+)?$/.test(v)) {
    const n = Number(v)
    if (n > 20000 && n < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86_400_000).toISOString().slice(0, 10)
  }
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v)
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3]
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  }
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined
}

const clean = (v: string) => v.replace(/^(-?\d+)\.0+$/, '$1').trim() // 59758.0 → 59758
const yes = (v: string) => Boolean(v) && !/^(0|no|n|false|-|none)$/i.test(v.trim())
const yesNo = (v: string) => (!v ? undefined : /^(y|yes|1|true)/i.test(v) ? 'Yes' : /^(n|no|0|false)/i.test(v) ? 'No' : v)

export type ImportOptions = { status: 'applicant' | 'accepted'; price: number /* cents */; existing: Enrollment[]; by: string }

export function importWorkbook(sheets: Sheet[], o: ImportOptions) {
  const enrollments: Enrollment[] = []
  const donations: Donation[] = []
  const skipped: string[] = []
  const today = new Date().toISOString().slice(0, 10)
  const seen = new Set(o.existing.map((e) => `${e.student.firstName} ${e.student.lastName}`.toLowerCase()))

  // Some tabs (e.g. "Canceled") keep an older heading row that no longer lines up
  // with their data. Use whichever heading row fits the data best: the tab's own
  // or the main applicants tab's, judged by how many email columns hold emails.
  const mainHead = sheets.find((s) => s.rows[0]?.map(key).includes('studentapplicationreceived'))?.rows[0]
  const fit = (head: string[], rows: string[][]) => head.reduce((n, h, i) => n + (key(h).includes('email') ? rows.filter((r) => /@/.test(r[i] ?? '')).length - rows.filter((r) => r[i] && !/@/.test(r[i])).length : 0), 0)

  for (const sheet of sheets) {
    const [ownHead, ...rows] = sheet.rows
    if (!ownHead) continue
    const head = mainHead && ownHead !== mainHead && fit(mainHead, rows) > fit(ownHead, rows) ? mainHead : ownHead
    const cols = head.map(key)
    const col = (r: string[], ...names: string[]) => { for (const n of names) { const i = cols.indexOf(n); if (i >= 0 && r[i]) return clean(r[i]) } return '' }

    if (/nominat|reunion/i.test(sheet.name)) continue

    if (/donat/i.test(sheet.name) || (cols.includes('amount') && !cols.includes('studentapplicationreceived'))) {
      for (const r of rows) {
        const amount = Math.round(parseFloat(col(r, 'amount').replace(/[$,\s]/g, '')) * 100) || 0
        const who = col(r, 'whoprogram', 'organization', 'program')
        if (!amount && !who) continue
        donations.push({
          id: newId(), date: excelDate(col(r, 'date')) ?? today,
          firstName: col(r, 'firstname') || undefined, lastName: col(r, 'lastname') || undefined, organization: who || undefined,
          address: col(r, 'address') || undefined, email: normEmail(col(r, 'email')) || undefined, phone: col(r, 'phone') || undefined, amount,
        })
      }
      continue
    }

    if (!cols.includes('firstname') || !cols.includes('lastname')) continue
    const status = /cancel|withdr/i.test(sheet.name) ? 'withdrawn' : o.status

    for (const r of rows) {
      const firstName = col(r, 'firstname'), lastName = col(r, 'lastname')
      if (!firstName || !lastName || /^[\d.,$\s]+$/.test(lastName)) continue // blank, partial or totals rows
      const name = `${firstName} ${lastName}`.trim()
      if (seen.has(name.toLowerCase())) { skipped.push(`${name} (already in the dashboard)`); continue }
      seen.add(name.toLowerCase())

      const profile: Profile = {}
      cols.forEach((c, i) => { const k = PROFILE_COLS[c]; if (k && r[i] && !profile[k]) profile[k] = clean(r[i]) })
      for (const k of ['canBike', 'inboundConnecting', 'outboundConnecting', 'extension'] as const) if (profile[k]) profile[k] = yesNo(profile[k])
      if (profile.program && /^\d+$/.test(profile.program)) delete profile.program
      const birth = excelDate(col(r, 'birthdate', 'dateofbirth'))
      if (birth) profile.birthdate = birth

      const guardians: Guardian[] = [
        { relation: 'Mother', name: col(r, 'mothersname'), email: normEmail(col(r, 'mothersemail')), phone: col(r, 'motherscellphone', 'mothershomephone') || undefined },
        { relation: 'Father', name: col(r, 'fathersname'), email: normEmail(col(r, 'fathersemail')), phone: col(r, 'fatherscellphone', 'fathershomephone') || undefined },
      ].filter((g) => g.name || g.email)
      // Parents sometimes share one address: keep it once.
      if (guardians.length === 2 && guardians[0].email && guardians[0].email === guardians[1].email) guardians[1].email = ''

      const notes: string[] = []
      const checklist = DEFAULT_CHECKLIST.map((c) => ({ ...c, done: false as boolean, doneAt: undefined as string | undefined }))
      cols.forEach((c, i) => {
        const k = CHECK_COLS[c], v = clean(r[i] ?? '')
        if (!k || !yes(v)) return
        const item = checklist.find((x) => x.key === k)!
        item.done = true
        item.doneAt = excelDate(v) ?? item.doneAt
        // "Yes/ADHD and sleepwalking/…" carries medical detail; keep it for staff, not in a checkbox.
        if (k === 'medical' && v.includes('/')) notes.push(`Medical (from spreadsheet): ${v.split('/').slice(1).join(' / ')}`)
      })
      const appDate = excelDate(col(r, 'studentapplicationreceived'))

      const payments = cols.flatMap((c, i) => {
        if (!/^(payment|deposit)\d+$/.test(c) || !r[i]) return []
        const v = r[i].trim(), amt = Math.round(parseFloat(v.replace(/[$,\s]/g, '')) * 100)
        if (/^[$\d.,\s]+$/.test(v) && amt > 0) return [{ id: newId(), date: today, amount: amt, method: 'other' as const, note: `Imported from spreadsheet (${head[i]})` }]
        notes.push(`${head[i]}: ${v}`)
        return []
      })
      const paidInFull = col(r, 'paidinfull')
      if (paidInFull && !/^(yes|y|1|x)$/i.test(paidInFull)) notes.push(`Paid in full column: ${paidInFull}`)
      const families = col(r, 'familynames')
      if (families) notes.push(`Family names: ${families}`)

      enrollments.push({
        id: newId(), tripId: '',
        student: { firstName, lastName, email: normEmail(col(r, 'email')) || undefined },
        guardians,
        profile,
        price: o.price,
        schedule: defaultSchedule(o.price),
        payments,
        checklist,
        uploads: [],
        status,
        staffNotes: notes.join('\n') || undefined,
        createdAt: appDate ? `${appDate}T12:00:00.000Z` : new Date().toISOString(),
      })
    }
  }
  return { enrollments, donations, skipped }
}
