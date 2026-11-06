import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { configure, emptyDatabase } from './_setup'

// The old file-based portal.json (and access-log.jsonl) must come across, once, when the app first meets an empty database.
const dir = mkdtempSync(join(tmpdir(), 'ile-legacy-'))
process.env.PORTAL_DATA_DIR = dir
configure()

let db: typeof import('../lib/portal/db')
let store: typeof import('../lib/portal/store')

before(async () => {
  await emptyDatabase()
  const { encrypt } = await import('../lib/portal/crypto')
  const old = {
    trips: [{ id: 'ile-2027', name: 'Old Trip', departs: '2027-06-20', returns: '2027-07-10', itinerary: [], packing: [], contacts: [], importantDates: [], forms: [], announcements: '', outboundFlight: '', returnFlight: '' }],
    enrollments: [
      { id: 'e1', tripId: 'ile-2027', student: { firstName: 'Old', lastName: 'Student' }, guardians: [{ name: 'G', email: 'g@example.com' }], price: 600000, schedule: [], payments: [{ id: 'p1', date: '2026-10-01', amount: 60000, method: 'check' }], checklist: [], createdAt: '2026-10-01T00:00:00Z' },
      { id: 'e2', tripId: 'ile-2027', student: { firstName: 'Second', lastName: 'Kid' }, guardians: [], price: 600000, schedule: [], payments: [], checklist: [], createdAt: '2026-10-02T00:00:00Z' },
    ],
    staff: [{ email: 'boss@example.com', passwordHash: 'x.y', addedAt: '2026-10-01T00:00:00Z', addedBy: 'PORTAL_ADMINS' }],
    donations: [{ id: 'd1', amount: 5000 }],
    tokens: [{ hash: 'abc', email: 'g@example.com', exp: 1, scope: 'family' }],
  }
  writeFileSync(join(dir, 'portal.json'), encrypt(Buffer.from(JSON.stringify(old))))
  writeFileSync(join(dir, 'access-log.jsonl'), [
    JSON.stringify({ ts: '2026-10-05T10:00:00.000Z', email: 'boss@example.com', action: 'viewed document', target: 'Old Student' }),
    JSON.stringify({ ts: '2026-10-06T10:00:00.000Z', email: 'boss@example.com', action: 'exported', detail: 'students' }),
  ].join('\n') + '\n')
  db = await import('../lib/portal/db')
  store = await import('../lib/portal/store')
})
after(async () => { await db.pool().end() })

test('the old file is imported into the database', async () => {
  const d = await store.read()
  assert.equal(d.trips[0].name, 'Old Trip')
  assert.deepEqual(d.enrollments.map((e) => e.id), ['e1', 'e2'])
  assert.equal(d.enrollments[0].payments[0].amount, 60000)
  assert.equal(d.staff?.[0].email, 'boss@example.com')
  assert.equal(d.donations?.[0].id, 'd1')
})

test('the old files are set aside so they are not imported twice', () => {
  assert.ok(!existsSync(join(dir, 'portal.json')))
  assert.ok(existsSync(join(dir, 'portal.json.imported')))
  assert.ok(existsSync(join(dir, 'access-log.jsonl.imported')))
})

test('the access log came across, newest first', async () => {
  const { recentAudit } = await import('../lib/portal/audit')
  const log = await recentAudit()
  assert.deepEqual(log.map((l) => l.action), ['exported', 'viewed document'])
})

test('a second start does not import again, even if a file turns up', async () => {
  writeFileSync(join(dir, 'portal.json'), '{"trips":[],"enrollments":[]}') // not even valid encrypted data
  await store.update((d) => { d.enrollments = d.enrollments.filter((e) => e.id !== 'e2') })
  // A fresh process would run ready() again; simulate by clearing the module's memo.
  ;(globalThis as { __ileStore?: unknown }).__ileStore = undefined
  const d = await store.read()
  assert.deepEqual(d.enrollments.map((e) => e.id), ['e1'])
})
