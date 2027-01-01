import 'server-only'
import { readFile, rename } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { randomUUID } from 'crypto'
import type { PoolConnection, RowDataPacket } from 'mysql2/promise'
import type { PortalData, Trip, Enrollment, ChecklistItem, Installment, StaffAccount, Donation, Campaign, PendingImport, Destination, Season } from './types'
import { PROGRAM } from '@/lib/program'
import { defaultDestinations, defaultSeason } from './passport'
import { encrypt, decrypt } from './crypto'
import { DIR } from './dir'
import { pool, transaction, dbReady } from './db'
import { importLegacyAudit } from './audit'
import builtinForms from '@/content/portal-forms/forms.json'
import type { FormTemplate } from './types'

// The portal's records live in MariaDB (see db.ts). Each trip, student, donation,
// staff login and email campaign is one encrypted row; the rest of the app keeps
// working with one PortalData object through read() and update(), as before.
//
//   read()    a consistent snapshot. Cached until some process changes the data.
//   update()  read-modify-write inside a transaction that holds a database-wide
//             lock, so writers in any number of processes take turns and a failed
//             update changes nothing. Only the rows that changed are written.
//
// ILE enrolls on the order of a hundred students a year, so loading everything
// for each snapshot is cheap. If the data ever outgrows that, the rows are already
// keyed by kind and id.
//
// Uploaded files stay on disk under PORTAL_DATA_DIR (encrypted; see files.ts).
// An older portal.json in that folder is imported once, automatically, the first
// time the app connects to an empty database, then renamed to portal.json.imported.

export { DIR }
const LEGACY_FILE = join(DIR, 'portal.json')

export const newId = () => randomUUID().replace(/-/g, '').slice(0, 12)

const dollars = (n: number) => Math.round(n * 100)

/** $600 deposit once accepted (due a week after acceptance; see depositDueOnAcceptance), $1,000 by April 1, balance by June 1. */
export function defaultSchedule(priceCents: number, year = PROGRAM.year): Installment[] {
  const deposit = dollars(600)
  const second = dollars(1000)
  return [
    { label: DEPOSIT_LABEL, amount: deposit, due: `${year - 1}-12-01` },
    { label: 'Second Payment', amount: second, due: `${year}-04-01` },
    { label: 'Final Balance', amount: Math.max(0, priceCents - deposit - second), due: `${year}-06-01` },
  ]
}

export const ADJUST_KINDS = { scholarship: 'Scholarship', discount: 'Discount', donation: 'Donation', charge: 'Extra Charge' } as const
export const basePriceOf = (e: Enrollment) => e.basePrice ?? e.price
/** Signed amount of an adjustment: negative lowers the price. */
export const adjustDelta = (a: { kind: string; amount: number }) => (a.kind === 'charge' ? a.amount : -a.amount)

/** Sets price from basePrice and adjustments, then fits the payment schedule to it (see rebalanceSchedule). */
export function applyAdjustments(e: Enrollment) {
  e.basePrice = basePriceOf(e)
  e.price = Math.max(0, e.basePrice + (e.adjustments ?? []).reduce((s, a) => s + adjustDelta(a), 0))
  rebalanceSchedule(e)
}

/** Keeps the installments in order and makes them add up to the price: the last one takes up the difference, and earlier ones shrink only if the price is lower than they are. */
export function rebalanceSchedule(e: Enrollment) {
  if (!e.schedule.length) return
  let left = e.price
  e.schedule.forEach((s, i) => {
    const last = i === e.schedule.length - 1
    s.amount = last ? left : Math.min(s.amount, left)
    left -= s.amount
  })
}

/** Every student needs a UK ETA, approved at least two weeks before the group departs. */
export const ETA_URL = 'https://www.gov.uk/eta'
export const etaDue = (trip: { departs: string }) => new Date(Date.parse(trip.departs + 'T00:00:00Z') - 14 * 86_400_000).toISOString().slice(0, 10)

/** The ILE office mailing address, used wherever a trip has no custom one set. */
export const DEFAULT_OFFICE_ADDRESS = 'Irish Life Experience\n1 Central Street, Suite 205\nMiddleton, MA 01949'
/** A trip's office mailing address: the staff-entered one, or the ILE default above. */
export const officeAddress = (trip: { mailingAddress?: string }) => trip.mailingAddress?.trim() || DEFAULT_OFFICE_ADDRESS

export const DEPOSIT_LABEL = 'Deposit (Due After Acceptance)'
export const DEPOSIT_DAYS = 7

/** On acceptance: the unpaid deposit falls due a week from today (never after the next installment). */
export function depositDueOnAcceptance(e: Enrollment, today = isoToday()) {
  const first = e.schedule[0]
  if (!first || !/^deposit/i.test(first.label) || paidTotal(e) >= first.amount) return
  const due = new Date(Date.parse(today + 'T00:00:00Z') + DEPOSIT_DAYS * 86_400_000).toISOString().slice(0, 10)
  const cap = e.schedule[1]?.due
  first.due = cap && due > cap ? cap : due
  first.label = DEPOSIT_LABEL
}

// The same steps, in the same order, as the office's applicant spreadsheet.
// Uploads, medical info and returned forms tick their own items.
export const DEFAULT_CHECKLIST: Omit<ChecklistItem, 'done'>[] = [
  { key: 'application', label: 'Student Application Received' },
  { key: 'parentApp', label: 'Parent Application Received' },
  { key: 'teacherRec', label: 'Teacher Recommendation Received' },
  { key: 'counselorRec', label: 'Counselor Recommendation Received' },
  { key: 'transcript', label: 'Transcript Received' },
  { key: 'acceptance', label: 'Acceptance Portal Received' },
  { key: 'flight', label: 'Flight Information Received' },
  { key: 'medical', label: 'Medical Information Received' },
  { key: 'agreement', label: 'Participant and Parent Release Received' },
  { key: 'passport', label: 'Passport Information Received' },
  { key: 'permission', label: 'Permission to Travel Signed, Notarized, and Mailed' },
  { key: 'physician', label: "Physician's Forms Uploaded" },
  { key: 'photo', label: 'Current Headshot Uploaded and Mailed' },
  { key: 'medicalDeposit', label: '$100 Medical Deposit Check Mailed' },
  { key: 'insurance', label: 'Medical Insurance Card Uploaded' },
  { key: 'eta', label: 'UK Electronic Travel Authorization (ETA) Approved' },
  { key: 'travelApp', label: 'Travel App Received (Typically about three weeks prior to departure)' },
  { key: 'reminder', label: 'Outstanding Reminder Sent', staffOnly: true },
]

/** Checklist items a returned blank form can tick (chosen when staff add the form). */
export const FORM_CHECKLIST_KEYS = ['agreement', 'permission', 'physician'] as const

// Older records used a shorter list; carry their ticks over.
const LEGACY: Record<string, string[]> = { recommendations: ['teacherRec', 'counselorRec'], contracts: ['agreement'] }

/** Brings a student's checklist up to the current list, keeping what's already ticked. */
export function normalizeChecklist(e: Enrollment) {
  const old = new Map((e.checklist ?? []).map((c) => [c.key, c]))
  for (const [from, tos] of Object.entries(LEGACY)) {
    const c = old.get(from)
    if (c) for (const k of tos) if (!old.has(k)) old.set(k, { ...c, key: k })
  }
  e.checklist = DEFAULT_CHECKLIST.map((d) => {
    const c = old.get(d.key)
    return { ...d, done: c?.done ?? false, doneAt: c?.doneAt, note: c?.note }
  })
}

export function tick(e: Enrollment, key: string, date = new Date().toISOString().slice(0, 10)) {
  const c = e.checklist.find((x) => x.key === key)
  if (c && !c.done) { c.done = true; c.doneAt = date }
}

// The 2027 group flights, and the placeholders a trip set up before they were booked still shows.
// Staff can edit the text on the Trip page; only an untouched placeholder is replaced (see shape).
const GROUP_FLIGHTS = {
  out: 'Aer Lingus (EI) 136, Monday, June 28. Leaves Boston Logan (BOS) at 9:15 PM and lands in Dublin (DUB) at 8:25 AM on Tuesday, June 29. Meeting time at Logan will be posted here.',
  home: 'Aer Lingus (EI) 135, Friday, July 23. Leaves Shannon (SNN) at 1:45 PM and lands at Boston Logan (BOS) at 3:40 PM. All times are local.',
}
const OLD_OUT = 'Group flight from Boston Logan (BOS). Flight number and meeting time will be posted here.'
const OLD_HOME = 'Group flight back to Boston Logan (BOS). Arrival time will be posted here.'

function seedTrip(): Trip {
  return {
    id: `ile-${PROGRAM.year}`,
    name: `Irish Life Experience ${PROGRAM.year}`,
    departs: PROGRAM.departs,
    returns: PROGRAM.returns,
    outboundFlight: GROUP_FLIGHTS.out,
    returnFlight: GROUP_FLIGHTS.home,
    itinerary: [
      { date: PROGRAM.departs, base: 'In the air', title: 'Depart Boston, Massachusetts', details: '' },
      { date: PROGRAM.departs, base: 'Waterford', title: 'Waterford', details: '' },
      { date: PROGRAM.departs, base: 'Dublin', title: 'Dublin', details: '' },
      { date: PROGRAM.departs, base: 'Killarney', title: 'Killarney', details: '' },
      { date: PROGRAM.departs, base: 'Galway', title: 'Galway', details: '' },
      { date: PROGRAM.returns, base: 'Shannon', title: 'Depart Shannon, Ireland', details: '' },
    ],
    packing: [
      'Passport (Plus a photocopy packed separately)',
      'Rain jacket and waterproof shoes',
      'Layers: Sweaters or fleeces for cool evenings',
      'Comfortable walking shoes',
      'Athletic clothes for workshops (Hurling, Gaelic football, dance)',
      'Phone, charger, and a UK/Ireland plug adapter (Type G)',
      'Spending money-$500-$700 recommended',
      'Any medications, in original packaging',
    ],
    contacts: [
      { name: 'ILE Office', role: 'Questions about payments, forms, and the trip', phone: '855-474-7454', email: 'info@irishlifeexperience.com' },
    ],
    importantDates: [
      { date: `${PROGRAM.year}-01-01`, label: 'Pay in Full by Today for the Early-Bird Rate' },
      { date: `${PROGRAM.year}-04-01`, label: '$1,000 Second Payment Due' },
      { date: `${PROGRAM.year}-04-01`, label: 'Final Application Deadline' },
      { date: `${PROGRAM.year}-06-01`, label: 'Final Balance Due' },
      { date: PROGRAM.departs, label: 'Departure from Boston, Massachusetts' },
      { date: PROGRAM.returns, label: 'Return to Boston, Massachusetts' },
    ],
    souvenirs: [
      { group: 'Traditional Irish Souvenirs and Keepsakes' },
      { name: 'Ireland Fridge Magnet', price: '€4-7' },
      { name: 'Ireland Mug', price: '€10-15' },
      { name: 'Ireland Postcard', price: '€1-2' },
      { name: 'Irish Christmas Ornament', price: '€6-15' },
      { name: 'Irish Keychain or Keyring', price: '€5-8' },
      { name: 'Irish Miniature Castle', price: '€8-15' },
      { name: 'Irish Snow Globe', price: '€8-15' },
      { name: 'Irish Souvenir Plate', price: '€10-20' },
      { name: 'Irish Stickers', price: '€2-4' },
      { name: 'Irish-Themed Notebook', price: '€5-12' },
      { name: 'Irish-Themed Tote Bag', price: '€8-15' },
      { name: 'Shamrock Pin or Badge', price: '€3-5' },
      { name: 'Small Irish Flag', price: '€3-6' },
      { name: 'Small Irish Sheep Souvenir', price: '€6-12' },
      { group: 'Clothing and Accessories' },
      { name: 'Aran Knit Sweater', price: '€55-140+' },
      { name: 'Donegal Tweed Cap', price: '€28-55' },
      { name: 'Guinness T-Shirt', price: '€25-35' },
      { name: 'Ireland Baseball Cap', price: '€12-20' },
      { name: 'Ireland Hoodie', price: '€35-60' },
      { name: 'Ireland T-Shirt', price: '€15-30' },
      { name: 'Ireland Tracksuit Top', price: '€45-80' },
      { name: 'Irish Beanie Hat', price: '€12-25' },
      { name: 'Irish Rugby Scarf', price: '€15-30' },
      { name: 'Irish Rugby Shirt', price: '€45-85' },
      { name: 'Irish Scarf', price: '€25-50' },
      { name: 'Irish Wool Gloves', price: '€15-25' },
      { name: 'Irish-Themed Pajamas', price: '€20-35' },
      { name: 'Shamrock Socks', price: '€7-12' },
      { group: 'GAA and Traditional Irish Sporting Gear' },
      { name: 'County GAA Scarf', price: '€15-25' },
      { name: 'County GAA Socks', price: '€8-12' },
      { name: 'GAA Hoodie or Half-Zip', price: '€40-65' },
      { name: 'GAA Keychain', price: '€5-10' },
      { name: 'GAA Shorts', price: '€20-30' },
      { name: 'GAA Supporter Hat', price: '€12-20' },
      { name: 'GAA Training Shirt', price: '€35-55' },
      { name: 'GAA Water Bottle', price: '€10-18' },
      { name: 'Gaelic Football', price: '€13-25' },
      { name: 'Gaelic Football Gloves', price: '€15-20' },
      { name: 'Hurley and Ball Starter Set', price: '€22-40' },
      { name: 'Hurley Grip', price: '€5-8' },
      { name: 'Junior Hurley', price: '€20-35' },
      { name: 'Official Adult County GAA Jersey', price: '€55-78' },
      { name: 'Official Youth GAA Jersey', price: '€38-55' },
      { name: 'Replica GAA Jersey', price: '€35-50' },
      { name: 'Sliotar (Hurling Ball)', price: '€7-15' },
      { name: 'Traditional Ash Hurley', price: '€45-70' },
      { group: 'Jewelry and Traditional Gifts' },
      { name: 'Birthstone Claddagh Jewelry', price: '€25-60' },
      { name: 'Celtic Knot Necklace', price: '€15-35' },
      { name: 'Celtic Knot Ring', price: '€15-35' },
      { name: 'Irish Bracelet', price: '€7-20' },
      { name: 'Irish Friendship Bracelet', price: '€5-15' },
      { name: 'Shamrock Earrings', price: '€8-20' },
      { name: 'Silver-Plated Claddagh Ring', price: '€16-25' },
      { name: 'Simple Claddagh Ring', price: '€15-40' },
      { name: 'Sterling Silver Jewelry', price: '€35-100+' },
      { name: 'Trinity Knot Pendant', price: '€12-30' },
      { group: 'Food, Sweets, and Treats' },
      { name: 'Butlers Chocolate Box', price: '€8-20' },
      { name: 'Cadbury Chocolate Bar', price: '€2-4' },
      { name: 'Irish Biscuits', price: '€3-7' },
      { name: 'Irish Candy Assortment', price: '€4-8' },
      { name: 'Irish Caramel or Tablet Fudge', price: '€4-8' },
      { name: 'Irish Chocolate Gift Box', price: '€5-12' },
      { name: 'Irish Fudge', price: '€4-10' },
      { name: 'Irish Honey', price: '€6-12' },
      { name: 'Irish Jam or Preserves', price: '€4-8' },
      { name: 'Irish Tea Tin', price: '€6-10' },
      { name: 'Irish Toffee or Sweets', price: '€3-7' },
      { name: 'Irish-Made Chocolate Bars', price: '€3-6' },
      { name: 'Shortbread Tin', price: '€6-12' },
      { name: 'Tayto Crisps Multipack', price: '€3-5' },
      { group: 'Special Keepsakes and Crafts' },
      { name: 'Belleek China', price: '€20-60+' },
      { name: 'Handcrafted Wooden Keepsake', price: '€10-30' },
      { name: 'Irish Artwork or Prints', price: '€15-40' },
      { name: 'Irish Book or Folklore Collection', price: '€10-25' },
      { name: 'Irish Handmade Ornament', price: '€10-25' },
      { name: 'Irish Landscape Calendar', price: '€8-15' },
      { name: 'Irish Linen Tea Towel', price: '€10-18' },
      { name: 'Irish Pottery', price: '€15-40' },
      { name: 'Irish Wool Blanket', price: '€60-150+' },
      { name: 'Irish-Made Candle', price: '€15-30' },
      { name: 'Small Irish Craft Sculpture', price: '€15-40' },
      { name: 'Waterford Crystal', price: '€50-150+' },
      { group: 'Music, Books, and Culture' },
      { name: 'Bodhrán (Traditional Irish Drum)', price: '€25-60+' },
      { name: "Children's Irish Storybook", price: '€8-15' },
      { name: 'Irish Folklore Book', price: '€10-20' },
      { name: 'Irish History Book', price: '€12-25' },
      { name: 'Irish Music CD', price: '€10-18' },
      { name: 'Irish Poetry Collection', price: '€10-18' },
      { name: 'Irish Songbook', price: '€10-20' },
      { name: 'Irish-Language Dictionary', price: '€8-15' },
      { name: 'Irish-Themed Playing Cards', price: '€5-10' },
      { name: 'Traditional Irish Instrument Souvenir', price: '€10-30' },
      { group: 'Fun Gifts for Friends and Family' },
      { name: 'Irish Novelty Mug', price: '€8-15' },
      { name: 'Irish-Themed Bag', price: '€8-20' },
      { name: 'Irish-Themed Phone Case', price: '€10-20' },
      { name: 'Irish-Themed Puzzle', price: '€10-18' },
      { name: 'Miniature Irish Pub Souvenir', price: '€10-25' },
      { name: 'Shamrock Sunglasses', price: '€5-10' },
      { name: 'Sheep Plush Toy', price: '€8-18' },
    ],
    announcements: '',
    forms: [],
  }
}

type BuiltinForm = { id: string; title: string; description?: string; file: string; required?: boolean; returnBy?: 'upload' | 'mail'; notarize?: boolean; checklistKey?: string }
const BUILTIN_FORMS: FormTemplate[] = (builtinForms as BuiltinForm[]).map((f) => ({
  id: `builtin-${f.id}`, title: f.title, description: f.description, fileName: f.file, required: f.required ?? true, returnBy: f.returnBy, notarize: f.notarize, checklistKey: f.checklistKey,
  mime: f.file.toLowerCase().endsWith('.pdf') ? 'application/pdf' : f.file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
  builtin: f.file,
}))

const empty = (): PortalData => ({ trips: [], enrollments: [] })

/** Fills in anything an older record is missing, so the rest of the app can rely on it. */
function shape(data: PortalData): PortalData {
  if (!data.trips?.length) data.trips = [seedTrip()]
  data.enrollments ??= []
  data.staff ??= []
  data.donations ??= []
  data.campaigns ??= []
  data.destinations ??= []
  data.seasons ??= []
  // Adventure Passport: seed the default season-one catalog once, and a season per trip. Staff edit
  // both on the back end afterwards, so this never overwrites their changes (it only fills what's empty).
  if (!data.destinations.length) data.destinations = defaultDestinations(newId)
  for (const t of data.trips) {
    if (!data.seasons!.some((s) => s.tripId === t.id)) data.seasons!.push(defaultSeason(newId, t, data.destinations!))
  }
  for (const t of data.trips) {
    t.forms ??= []
    if (t.id === 'ile-2027' && t.outboundFlight === OLD_OUT) t.outboundFlight = GROUP_FLIGHTS.out
    if (t.id === 'ile-2027' && t.returnFlight === OLD_HOME) t.returnFlight = GROUP_FLIGHTS.home
    // Forms shipped with the site (content/portal-forms) appear unless staff removed them.
    for (const f of BUILTIN_FORMS) if (!t.forms.some((x) => x.id === f.id) && !t.hiddenForms?.includes(f.id)) t.forms.push(f)
  }
  // The $1,000 moved from March 1 to April 1 (Dec 2026). Done once per trip and then marked, so
  // a different date staff choose for a family afterwards is left alone.
  for (const t of data.trips) {
    if (t.secondPaymentApril) continue
    t.secondPaymentApril = true
    const march = `${t.departs.slice(0, 4)}-03-01`, april = `${t.departs.slice(0, 4)}-04-01`
    for (const d of t.importantDates ?? []) if (d.date === march && d.label === '$1,000 Second Payment Due') d.date = april
    for (const e of data.enrollments) if (e.tripId === t.id) for (const s of e.schedule) if (s.label === 'Second payment' && s.due === march) s.due = april
  }
  // The deposit moved from "with application" to "after acceptance" (Dec 16, 2026). Applicants get
  // their date when accepted; families already accepted and unpaid get a week from acceptance, but
  // no earlier than Dec 23, 2026 (a week after the change), so nobody turns past due overnight.
  for (const e of data.enrollments) {
    const first = e.schedule[0]
    if (first?.label !== 'Deposit (with application)') continue
    first.label = DEPOSIT_LABEL
    if (statusOf(e) !== 'accepted' || paidTotal(e) >= first.amount) continue
    const accepted = (e.review?.decision === 'approved' ? e.review.at : e.statusChangedAt ?? e.createdAt).slice(0, 10)
    let due = new Date(Date.parse(accepted + 'T00:00:00Z') + DEPOSIT_DAYS * 86_400_000).toISOString().slice(0, 10)
    if (due < '2026-12-23') due = '2026-12-23'
    const cap = e.schedule[1]?.due
    first.due = cap && due > cap ? cap : due
  }
  // Title-case the standard installment labels; older data stored some lower-cased,
  // e.g. "Deposit (due after acceptance)" and "Second payment".
  const CANON_LABELS = [DEPOSIT_LABEL, 'Second Payment', 'Final Balance']
  for (const e of data.enrollments) for (const s of e.schedule) {
    const canon = CANON_LABELS.find((x) => x.toLowerCase() === s.label.toLowerCase())
    if (canon) s.label = canon
  }
  for (const e of data.enrollments) { e.uploads ??= []; normalizeChecklist(e) }
  return data
}

// ── Rows ──

type Kind = 'trip' | 'enrollment' | 'donation' | 'staff' | 'campaign' | 'destination' | 'season' | 'pending'
type Row = { kind: Kind; id: string; pos: number; json: string }
const rowKey = (r: { kind: string; id: string }) => `${r.kind}\u0000${r.id}`
const fingerprint = (r: Row) => `${r.pos}|${r.json}`

/** Every record in the data, as the rows that store it. */
function toRows(d: PortalData): Row[] {
  const out: Row[] = []
  const list = <T,>(kind: Kind, items: T[] | undefined, id: (x: T) => string) =>
    (items ?? []).forEach((x, pos) => out.push({ kind, id: id(x), pos, json: JSON.stringify(x) }))
  list<Trip>('trip', d.trips, (x) => x.id)
  list<Enrollment>('enrollment', d.enrollments, (x) => x.id)
  list<Donation>('donation', d.donations, (x) => x.id)
  list<StaffAccount>('staff', d.staff, (x) => x.email)
  list<Campaign>('campaign', d.campaigns, (x) => x.id)
  list<Destination>('destination', d.destinations, (x) => x.id)
  list<Season>('season', d.seasons, (x) => x.id)
  if (d.pendingImport) out.push({ kind: 'pending', id: 'import', pos: 0, json: JSON.stringify(d.pendingImport) })
  return out
}

function fromRows(rs: Row[]): PortalData {
  const d = empty()
  for (const r of rs) {
    const v = JSON.parse(r.json)
    if (r.kind === 'trip') d.trips.push(v)
    else if (r.kind === 'enrollment') d.enrollments.push(v)
    else if (r.kind === 'donation') (d.donations ??= []).push(v)
    else if (r.kind === 'staff') (d.staff ??= []).push(v as StaffAccount)
    else if (r.kind === 'campaign') (d.campaigns ??= []).push(v)
    else if (r.kind === 'destination') (d.destinations ??= []).push(v as Destination)
    else if (r.kind === 'season') (d.seasons ??= []).push(v as Season)
    else if (r.kind === 'pending') d.pendingImport = v as PendingImport
  }
  return d
}

type Snapshot = { data: PortalData; stored: Map<string, string> }

async function loadAll(conn: PoolConnection | ReturnType<typeof pool>): Promise<Snapshot> {
  const [found] = await conn.query<RowDataPacket[]>('SELECT kind, id, pos, data FROM records ORDER BY kind, pos, id')
  const rs: Row[] = found.map((r) => ({ kind: r.kind, id: r.id, pos: r.pos, json: decrypt(r.data as Buffer).toString('utf8') }))
  const stored = new Map(rs.map((r) => [rowKey(r), fingerprint(r)]))
  return { data: shape(fromRows(rs)), stored }
}

/** Writes only what changed since `snap` was loaded. Returns whether anything did. */
async function saveChanges(conn: PoolConnection, snap: Snapshot, data: PortalData): Promise<boolean> {
  const now = toRows(data)
  const seen = new Set<string>()
  let changed = false
  for (const r of now) {
    const key = rowKey(r)
    if (seen.has(key)) throw new Error(`duplicate ${r.kind} id ${r.id}`)
    seen.add(key)
    if (snap.stored.get(key) === fingerprint(r)) continue
    await conn.query(
      'INSERT INTO records (kind, id, pos, data) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE pos = VALUES(pos), data = VALUES(data)',
      [r.kind, r.id, r.pos, encrypt(Buffer.from(r.json, 'utf8'))],
    )
    changed = true
  }
  for (const key of snap.stored.keys()) {
    if (seen.has(key)) continue
    const [kind, id] = key.split('\u0000')
    await conn.query('DELETE FROM records WHERE kind = ? AND id = ?', [kind, id])
    changed = true
  }
  if (changed) await conn.query("UPDATE meta SET v = v + 1 WHERE k = 'version'")
  return changed
}

/** The write path: takes the database-wide lock, loads, runs `fn`, saves what changed. */
async function locked<T>(fn: (data: PortalData, conn: PoolConnection) => T | Promise<T>): Promise<T> {
  return transaction(async (conn) => {
    await conn.query("SELECT v FROM meta WHERE k = 'lock' FOR UPDATE")
    const snap = await loadAll(conn)
    const out = await fn(snap.data, conn)
    await saveChanges(conn, snap, snap.data)
    return out
  })
}

// ── First run: bring in an older portal.json ──

async function importLegacy() {
  if (existsSync(LEGACY_FILE)) {
    await locked(async (d, conn) => {
      const [[m]] = await conn.query<RowDataPacket[]>("SELECT v FROM meta WHERE k = 'imported' FOR UPDATE")
      if (m.v) return
      const old = JSON.parse(decrypt(await readFile(LEGACY_FILE)).toString('utf8')) as PortalData
      // Sign-in tokens and codes from the old file are short-lived; people simply sign in again.
      d.trips = old.trips?.length ? old.trips : d.trips
      d.enrollments = old.enrollments ?? []
      d.staff = old.staff ?? []
      d.donations = old.donations ?? []
      d.campaigns = old.campaigns ?? []
      if (old.pendingImport) d.pendingImport = old.pendingImport
      shape(d)
      await conn.query("UPDATE meta SET v = 1 WHERE k = 'imported'")
    })
    await rename(LEGACY_FILE, `${LEGACY_FILE}.imported`).catch(() => undefined)
  }
  await importLegacyAudit()
}

type G = typeof globalThis & { __ileStore?: Promise<void>; __ileCache?: { ver: number; data: PortalData } }
const g = globalThis as G

function ready() {
  g.__ileStore ??= dbReady().then(importLegacy).catch((e) => { g.__ileStore = undefined; throw e })
  return g.__ileStore
}

// ── Public API ──

/** A snapshot of everything. Treat it as read-only; use update() to change data. */
export async function read(): Promise<PortalData> {
  await ready()
  const [[v]] = await pool().query<RowDataPacket[]>("SELECT v FROM meta WHERE k = 'version'")
  const cached = g.__ileCache
  if (cached && cached.ver === Number(v.v)) return structuredClone(cached.data)

  const conn = await pool().getConnection()
  try {
    await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT')
    const [[ver]] = await conn.query<RowDataPacket[]>("SELECT v FROM meta WHERE k = 'version'")
    const { data } = await loadAll(conn)
    await conn.query('COMMIT')
    g.__ileCache = { ver: Number(ver.v), data }
    return structuredClone(data)
  } finally {
    conn.release()
  }
}

/** Read-modify-write under a lock. The callback mutates `data` and may return a value; if it throws, nothing is saved. */
export async function update<T>(fn: (data: PortalData) => T | Promise<T>): Promise<T> {
  await ready()
  return locked((data) => fn(data))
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

/** Only accepted students' families can use the dashboard; applicants and withdrawn students can't sign in. */
export const isActive = (e: Enrollment) => (e.status ?? 'accepted') === 'accepted'
export const statusOf = (e: Enrollment) => e.status ?? 'accepted'

/** Has the family returned this form? Mail-in forms count once the office has the original. */
export const formDone = (e: Enrollment, f: FormTemplate) =>
  f.returnBy === 'mail' ? Boolean(e.originals?.[f.id]) : (e.uploads ?? []).some((u) => u.kind === 'form' && u.formId === f.id)

/** Ticks the checklist items that returned forms stand for (agreement, physician's forms, permission to travel). */
export function syncContracts(e: Enrollment, trip: Trip) {
  for (const key of FORM_CHECKLIST_KEYS) {
    const forms = trip.forms.filter((f) => f.checklistKey === key)
    if (forms.length && forms.every((f) => formDone(e, f))) tick(e, key)
  }
}

/**
 * Uploads that are medical or identity records: passport scans, insurance cards, physician's forms, and anything
 * labelled "other" (we can't tell what it is). Staff need a recent authenticator check to open them.
 */
export const isSensitiveUpload = (u: { kind: string; formId?: string }, trip: Trip) =>
  u.kind === 'passport' || u.kind === 'insurance' || u.kind === 'eta' || u.kind === 'other' ||
  (u.kind === 'form' && trip.forms.find((f) => f.id === u.formId)?.checklistKey === 'physician')

/** Age on the day the trip departs. */
export function ageAt(birthdate: string | undefined, onDate: string) {
  if (!birthdate || !/^\d{4}-\d{2}-\d{2}$/.test(birthdate)) return undefined
  const [by, bm, bd] = birthdate.split('-').map(Number)
  const [y, m, d] = onDate.split('-').map(Number)
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}

/** Checks the family has reported mailing that the office hasn't recorded yet. */
export const checksOnTheWay = (e: Enrollment) => (e.checkNotices ?? []).filter((c) => !c.receivedAt)

