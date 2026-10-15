import 'server-only'
import { mkdir, readFile, rename, writeFile, copyFile } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import type { PortalData, Trip, Enrollment, ChecklistItem, Installment } from './types'
import { PROGRAM } from '@/lib/program'
import { encrypt, decrypt } from './crypto'
import builtinForms from '@/content/portal-forms/forms.json'
import type { FormTemplate } from './types'

// A single JSON file holds the portal's data. ILE enrolls on the order of a
// hundred students a year, so this is plenty — and it needs no database on the
// small server. Writes are serialised and atomic (write temp file, rename), and
// the previous version is kept as portal.json.bak.
//
// PORTAL_DATA_DIR should point outside the app folder on the server so data
// survives every deploy; it defaults to ./.data (gitignored) for development.

export const DIR = process.env.PORTAL_DATA_DIR || join(process.cwd(), '.data')
const FILE = join(DIR, 'portal.json')

let queue: Promise<unknown> = Promise.resolve()

export const newId = () => randomUUID().replace(/-/g, '').slice(0, 12)

const dollars = (n: number) => Math.round(n * 100)

/** Facts from the public site: deposit with application, $1,000 by March 1, balance by June 1. */
export function defaultSchedule(priceCents: number, year = PROGRAM.year): Installment[] {
  const deposit = dollars(600)
  const second = dollars(1000)
  return [
    { label: 'Deposit (with application)', amount: deposit, due: `${year - 1}-12-01` },
    { label: 'Second payment', amount: second, due: `${year}-03-01` },
    { label: 'Final balance', amount: Math.max(0, priceCents - deposit - second), due: `${year}-06-01` },
  ]
}

export const DEFAULT_CHECKLIST: Omit<ChecklistItem, 'done'>[] = [
  { key: 'application', label: 'Application submitted' },
  { key: 'recommendations', label: 'Two recommendations received' },
  { key: 'transcript', label: 'School transcript received' },
  { key: 'contracts', label: 'Signed contracts & information packet returned' },
  { key: 'passport', label: 'Passport copy (valid for 6 months after return)' },
  { key: 'insurance', label: 'Proof of international health insurance' },
  { key: 'medical', label: 'Medical & dietary form' },
  { key: 'flight', label: 'Connecting-flight details (if not starting at Logan)' },
]

function seedTrip(): Trip {
  return {
    id: `ile-${PROGRAM.year}`,
    name: `Irish Life Experience ${PROGRAM.year}`,
    departs: PROGRAM.departs,
    returns: PROGRAM.returns,
    outboundFlight: 'Group flight from Boston Logan (BOS). Flight number and meeting time will be posted here.',
    returnFlight: 'Group flight back to Boston Logan (BOS). Arrival time will be posted here.',
    itinerary: [
      { date: PROGRAM.departs, base: 'In the air', title: 'Depart Boston Logan', details: 'Meet the ILE team at the airport and fly together overnight to Ireland.' },
      { date: PROGRAM.departs, base: 'Waterford', title: 'Waterford — first home base', details: 'Draft itinerary: staff will replace these entries with the day-by-day plan.' },
      { date: PROGRAM.departs, base: 'Dublin', title: 'Dublin', details: '' },
      { date: PROGRAM.departs, base: 'Killarney', title: 'Killarney', details: '' },
      { date: PROGRAM.departs, base: 'Galway', title: 'Galway', details: '' },
      { date: PROGRAM.returns, base: 'Home', title: 'Fly home to Boston', details: '' },
    ],
    packing: [
      'Passport (plus a photocopy packed separately)',
      'Rain jacket and waterproof shoes',
      'Layers: sweaters or fleeces for cool evenings',
      'Comfortable walking shoes',
      'Athletic clothes for workshops (hurling, Gaelic football, dance)',
      'Phone, charger and a UK/Ireland plug adapter (Type G)',
      'Spending money — $500–$700 recommended',
      'Any medications, in original packaging',
    ],
    contacts: [
      { name: 'ILE Office', role: 'Questions about payments, forms and the trip', phone: '855-474-7454', email: 'info@irishlifeexperience.com' },
    ],
    importantDates: [
      { date: `${PROGRAM.year}-01-01`, label: 'Pay in full by today for the early-bird rate' },
      { date: `${PROGRAM.year}-03-01`, label: '$1,000 second payment due' },
      { date: `${PROGRAM.year}-04-01`, label: 'Final application deadline' },
      { date: `${PROGRAM.year}-06-01`, label: 'Final balance due' },
      { date: PROGRAM.departs, label: 'Departure from Boston Logan' },
      { date: PROGRAM.returns, label: 'Return to Boston Logan' },
    ],
    announcements: '',
    forms: [],
  }
}

type BuiltinForm = { id: string; title: string; description?: string; file: string; required?: boolean; returnBy?: 'upload' | 'mail'; notarize?: boolean }
const BUILTIN_FORMS: FormTemplate[] = (builtinForms as BuiltinForm[]).map((f) => ({
  id: `builtin-${f.id}`, title: f.title, description: f.description, fileName: f.file, required: f.required ?? true, returnBy: f.returnBy, notarize: f.notarize,
  mime: f.file.toLowerCase().endsWith('.pdf') ? 'application/pdf' : f.file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
  builtin: f.file,
}))

const empty = (): PortalData => ({ trips: [seedTrip()], enrollments: [], tokens: [] })

async function readRaw(): Promise<PortalData> {
  if (!existsSync(FILE)) { const d = empty(); d.trips[0].forms.push(...BUILTIN_FORMS); return d }
  const data = JSON.parse(decrypt(await readFile(FILE)).toString('utf8')) as PortalData
  if (!data.trips?.length) data.trips = [seedTrip()]
  data.enrollments ??= []
  data.tokens ??= []
  for (const t of data.trips) {
    t.forms ??= []
    // Forms shipped with the site (content/portal-forms) appear unless staff removed them.
    for (const f of BUILTIN_FORMS) if (!t.forms.some((x) => x.id === f.id) && !t.hiddenForms?.includes(f.id)) t.forms.push(f)
  }
  for (const e of data.enrollments) e.uploads ??= []
  return data
}

async function writeRaw(data: PortalData) {
  await mkdir(DIR, { recursive: true })
  if (existsSync(FILE)) await copyFile(FILE, FILE + '.bak')
  const tmp = `${FILE}.${process.pid}.tmp`
  await writeFile(tmp, encrypt(Buffer.from(JSON.stringify(data, null, 2))), { mode: 0o600 })
  await rename(tmp, FILE)
}

export async function read(): Promise<PortalData> {
  await queue
  return readRaw()
}

/** Read-modify-write under a lock. The callback mutates `data` and may return a value. */
export function update<T>(fn: (data: PortalData) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const data = await readRaw()
    const out = await fn(data)
    await writeRaw(data)
    return out
  })
  queue = run.catch(() => undefined)
  return run
}

// ── Derived values ──

export const paidTotal = (e: Enrollment) => e.payments.reduce((s, p) => s + p.amount, 0)
export const balance = (e: Enrollment) => Math.max(0, e.price - paidTotal(e))

/** Each installment's status, applying payments in date order. */
export function scheduleStatus(e: Enrollment, today = isoToday()) {
  let paid = paidTotal(e)
  return e.schedule.map((s) => {
    const covered = Math.min(paid, s.amount)
    paid -= covered
    const state = covered >= s.amount ? 'paid' : s.due < today ? 'overdue' : covered > 0 ? 'partial' : 'due'
    return { ...s, covered, remaining: s.amount - covered, state: state as 'paid' | 'overdue' | 'partial' | 'due' }
  })
}

export function isoToday() {
  return new Date().toISOString().slice(0, 10)
}

export function daysUntil(iso: string, today = isoToday()) {
  const ms = Date.parse(iso + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')
  return Math.round(ms / 86_400_000)
}

export const money = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 })

export const emailsFor = (e: Enrollment) =>
  [...e.guardians.map((g) => g.email), e.student.email].filter(Boolean).map((x) => x!.toLowerCase())

export const isGuardian = (e: Enrollment, email: string) => e.guardians.some((g) => g.email.toLowerCase() === email)

/** Accepted students can use the dashboard; withdrawn ones keep their records but lose access. */
export const isActive = (e: Enrollment) => e.status !== 'withdrawn'

/** Has the family returned this form? Mail-in forms count once the office has the original. */
export const formDone = (e: Enrollment, f: FormTemplate) =>
  f.returnBy === 'mail' ? Boolean(e.originals?.[f.id]) : (e.uploads ?? []).some((u) => u.kind === 'form' && u.formId === f.id)

/** Ticks "Signed contracts" once every required form is back (uploaded, or original received by mail). */
export function syncContracts(e: Enrollment, trip: Trip) {
  const required = trip.forms.filter((f) => f.required)
  const c = e.checklist.find((x) => x.key === 'contracts')
  if (c && !c.done && required.length && required.every((f) => formDone(e, f))) { c.done = true; c.doneAt = new Date().toISOString().slice(0, 10) }
}

