import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { configure, emptyDatabase } from './_setup'

configure()

type Store = typeof import('../lib/portal/store')
let store: Store
let db: typeof import('../lib/portal/db')

before(async () => {
  await emptyDatabase()
  store = await import('../lib/portal/store')
  db = await import('../lib/portal/db')
})
after(async () => { await db.pool().end() })

const student = (id: string, last: string) => ({
  id, tripId: 'x', student: { firstName: 'Test', lastName: last }, guardians: [{ name: 'P', email: `${id}@example.com` }],
  price: 500000, schedule: [], payments: [], checklist: [], createdAt: new Date().toISOString(),
}) as unknown as import('../lib/portal/types').Enrollment

test('a fresh database starts with the seeded trip', async () => {
  const d = await store.read()
  assert.equal(d.trips.length, 1)
  assert.equal(d.enrollments.length, 0)
})

test('update saves, read sees it, and the cache follows changes', async () => {
  await store.read() // warm the cache
  await store.update((d) => { d.enrollments.push(student('a1', 'Alpha')) })
  const d = await store.read()
  assert.equal(d.enrollments.length, 1)
  assert.equal(d.enrollments[0].student.lastName, 'Alpha')
  // The caller gets its own copy: scribbling on it changes nothing.
  d.enrollments[0].student.lastName = 'Scribble'
  assert.equal((await store.read()).enrollments[0].student.lastName, 'Alpha')
})

test('an update that throws saves nothing', async () => {
  await assert.rejects(store.update((d) => { d.enrollments.push(student('boom', 'Boom')); throw new Error('nope') }), /nope/)
  assert.ok(!(await store.read()).enrollments.some((e) => e.id === 'boom'))
})

test('many simultaneous updates all land, none lost', async () => {
  const n = 25
  await Promise.all(Array.from({ length: n }, (_, i) => store.update((d) => { d.enrollments.push(student(`p${i}`, `Par${i}`)) })))
  const ids = new Set((await store.read()).enrollments.map((e) => e.id))
  for (let i = 0; i < n; i++) assert.ok(ids.has(`p${i}`), `p${i} missing`)
})

test('updates from a second connection pool are serialized by the database lock', async () => {
  // A second process would have its own pool; here a second pool stands in for it.
  const mysql = (await import('mysql2/promise')).default
  const other = mysql.createPool({ host: '127.0.0.1', user: '', database: process.env.PORTAL_DB_NAME, connectionLimit: 4 })
  const conn = await other.getConnection()
  await conn.beginTransaction()
  await conn.query("SELECT v FROM meta WHERE k = 'lock' FOR UPDATE") // "another process" is mid-write
  let finished = false
  const mine = store.update((d) => { d.enrollments.push(student('waits', 'Waits')) }).then(() => { finished = true })
  await new Promise((r) => setTimeout(r, 400))
  assert.equal(finished, false, 'update should wait for the other writer')
  await conn.commit(); conn.release()
  await mine
  assert.equal(finished, true)
  await other.end()
})

test('only changed rows are rewritten', async () => {
  await store.update(() => undefined) // records are tidied the first time they're loaded; let that settle
  const before = await db.rows<{ id: string; updated_at: Date }>("SELECT id, updated_at FROM records WHERE kind = 'enrollment' ORDER BY id")
  await new Promise((r) => setTimeout(r, 1100))
  await store.update((d) => { d.enrollments.find((e) => e.id === 'a1')!.staffNotes = 'hello' })
  const after = await db.rows<{ id: string; updated_at: Date }>("SELECT id, updated_at FROM records WHERE kind = 'enrollment' ORDER BY id")
  const changed = after.filter((r, i) => +r.updated_at !== +before[i].updated_at).map((r) => r.id)
  assert.deepEqual(changed, ['a1'])
})

test('removing a record deletes its row, and order is kept', async () => {
  await store.update((d) => { d.enrollments = d.enrollments.filter((e) => e.id !== 'p3') })
  const ids = (await store.read()).enrollments.map((e) => e.id)
  assert.ok(!ids.includes('p3'))
  await store.update((d) => { d.enrollments.reverse() })
  assert.deepEqual((await store.read()).enrollments.map((e) => e.id), [...ids].reverse())
})

test('stored records are encrypted', async () => {
  const [row] = await db.rows<{ data: Buffer }>("SELECT data FROM records WHERE kind = 'enrollment' AND id = 'a1'")
  assert.ok(row.data.subarray(0, 7).toString() === 'ILEENC1')
  assert.ok(!row.data.toString('latin1').includes('Alpha'))
})
