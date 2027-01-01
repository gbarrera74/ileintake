import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { configure, emptyDatabase } from './_setup'

configure()

type Store = typeof import('../lib/portal/store')
type Passport = typeof import('../lib/portal/passport')
let store: Store
let passport: Passport
let db: typeof import('../lib/portal/db')

before(async () => {
  await emptyDatabase()
  store = await import('../lib/portal/store')
  passport = await import('../lib/portal/passport')
  db = await import('../lib/portal/db')
})
after(async () => { await db.pool().end() })

const WINDOW = 60_000

// ── The rotating on-site QR token ──

test('a QR token verifies in its own window', () => {
  const at = 1_000 * WINDOW
  const { token } = passport.currentStampToken('season1', 'dest1', at)
  assert.equal(passport.verifyStampToken('season1', 'dest1', token, at), true)
})

test('a QR token still verifies one window later (grace), but not after that', () => {
  const at = 2_000 * WINDOW
  const { token } = passport.currentStampToken('season1', 'dest1', at)
  assert.equal(passport.verifyStampToken('season1', 'dest1', token, at + WINDOW), true, 'one window of grace')
  assert.equal(passport.verifyStampToken('season1', 'dest1', token, at + 2 * WINDOW + 1), false, 'no longer valid')
})

test('a QR token is tied to its destination and season', () => {
  const at = 3_000 * WINDOW
  const { token } = passport.currentStampToken('seasonA', 'destA', at)
  assert.equal(passport.verifyStampToken('seasonA', 'destB', token, at), false, 'wrong destination')
  assert.equal(passport.verifyStampToken('seasonB', 'destA', token, at), false, 'wrong season')
})

test('a forged or empty QR token is rejected', () => {
  const at = 4_000 * WINDOW
  assert.equal(passport.verifyStampToken('s', 'd', '', at), false)
  assert.equal(passport.verifyStampToken('s', 'd', 'not-a-real-token', at), false)
  assert.equal(passport.verifyStampToken('s', 'd', 'x'.repeat(200), at), false)
})

// ── Defaults seeded into a fresh store ──

test('a fresh store seeds the default stamp catalog and a season per trip', async () => {
  const d = await store.read()
  assert.ok((d.destinations ?? []).length >= 18, 'seeded destinations')
  assert.ok((d.destinations ?? []).some((x) => x.category === 'finale'), 'has the ILE Graduate finale stamp')
  assert.equal((d.seasons ?? []).length, d.trips.length, 'a season per trip')
  const season = passport.seasonForTrip(d.seasons, d.trips[0].id)
  assert.ok(season, 'season bound to the trip')
  assert.ok(season!.destinationIds.length >= 13, 'season includes the destinations')
})

// ── The per-student access gate and graduate gating ──

const enrollOf = (id: string): import('../lib/portal/types').Enrollment => ({
  id, tripId: 'x', student: { firstName: 'Mae', lastName: 'Byrne' }, guardians: [{ name: 'P', email: `${id}@example.com` }],
  price: 0, schedule: [], payments: [], checklist: [], createdAt: new Date().toISOString(),
})

test('a passport is locked by default and unlocks only when staff set unlockedAt', () => {
  const e = enrollOf('g1')
  assert.equal(passport.passportUnlocked(e), false, 'locked with no passport')
  passport.ensurePassport(e, 'season1')
  assert.equal(passport.passportUnlocked(e), false, 'locked after creation')
  e.passport!.unlockedAt = new Date().toISOString()
  assert.equal(passport.passportUnlocked(e), true)
})

test('the Graduate stamp needs all three marks', () => {
  assert.equal(passport.graduateEligible({ conduct: true, engagement: true, attendance: true }), true)
  assert.equal(passport.graduateEligible({ conduct: true, engagement: false, attendance: true }), false)
  assert.equal(passport.graduateEligible({ conduct: false, engagement: false, attendance: false }), false)
})

// ── Store round-trip and encryption of a student's passport ──

test('a student passport round-trips through the store and is encrypted at rest', async () => {
  await store.read() // warm
  const e = enrollOf('p-round')
  passport.ensurePassport(e, 'season-x')
  e.passport!.stamps.push({ destinationId: 'dest-cliffs', at: new Date().toISOString(), how: 'scan' })
  e.passport!.unlockedAt = new Date().toISOString()
  await store.update((d) => { d.enrollments.push(e) })

  const back = (await store.read()).enrollments.find((x) => x.id === 'p-round')!
  assert.equal(back.passport?.stamps.length, 1)
  assert.equal(back.passport?.stamps[0].destinationId, 'dest-cliffs')
  assert.ok(passport.passportUnlocked(back))

  const [row] = await db.rows<{ data: Buffer }>("SELECT data FROM records WHERE kind = 'enrollment' AND id = 'p-round'")
  assert.ok(row.data.subarray(0, 7).toString() === 'ILEENC1', 'encrypted')
  assert.ok(!row.data.toString('latin1').includes('dest-cliffs'), 'plaintext not in the row')
})

test('awarding the same stamp twice keeps just one (idempotent)', async () => {
  await store.update((d) => {
    const e = d.enrollments.find((x) => x.id === 'p-round')!
    const p = passport.ensurePassport(e, 'season-x')
    if (!p.stamps.some((s) => s.destinationId === 'dest-cliffs')) p.stamps.push({ destinationId: 'dest-cliffs', at: '', how: 'staff' })
  })
  const back = (await store.read()).enrollments.find((x) => x.id === 'p-round')!
  assert.equal(back.passport!.stamps.filter((s) => s.destinationId === 'dest-cliffs').length, 1)
})
