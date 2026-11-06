import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'module'
import { configure, emptyDatabase } from './_setup'

configure()
const require = createRequire(import.meta.url)

// A stand-in for the browser's cookie jar, so sessions can be exercised outside a real request.
const jar = new Map<string, string>()
const fakeCookies = async () => ({
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
  set: (name: string, value: string) => { jar.set(name, value) },
  delete: (name: string) => { jar.delete(name) },
})
const fakeHeaders = async () => new Headers({ 'user-agent': 'test-browser' })

let session: typeof import('../lib/portal/session')
let audit: typeof import('../lib/portal/audit')
let store: typeof import('../lib/portal/store')
let db: typeof import('../lib/portal/db')

before(async () => {
  await emptyDatabase()
  const nextHeaders = require('next/headers')
  Object.defineProperty(nextHeaders, 'cookies', { value: fakeCookies, configurable: true })
  Object.defineProperty(nextHeaders, 'headers', { value: fakeHeaders, configurable: true })
  process.env.PORTAL_ADMINS = 'boss@example.com'
  delete process.env.PORTAL_STAFF_MFA
  session = await import('../lib/portal/session')
  audit = await import('../lib/portal/audit')
  store = await import('../lib/portal/store')
  db = await import('../lib/portal/db')
})
after(async () => { await db.pool().end() })

test('safeNext only ever points inside the staff area or at a document', () => {
  const ok = ['/staff/students/abc/', '/staff/export/roster/', '/portal/file/abc123/', '/portal/file/abc123/?download=1']
  for (const n of ok) assert.equal(session.safeNext(n), n)
  for (const bad of ['https://evil.example/staff/', '//evil.example/', '/staff//evil.example', '/other/', 'javascript:alert(1)', '/staff/\r\nSet-Cookie: x=1', '/staff\\evil', '', undefined, null]) {
    assert.equal(session.safeNext(bad as string), '/staff/', String(bad))
  }
})

test('a staff session that just passed the authenticator can open sensitive records; one that did not, cannot', async () => {
  jar.clear()
  await session.startSession('staff', 'boss@example.com', { mfa: true })
  assert.equal(await session.stepUpOk(), true)

  jar.clear()
  await session.startSession('staff', 'boss@example.com') // e.g. signed in some other way
  assert.equal(await session.stepUpOk(), false)
})

test('the check expires after the window, and passing it again reopens the records', async () => {
  jar.clear()
  await session.startSession('staff', 'boss@example.com', { mfa: true })
  assert.equal(await session.stepUpOk(), true)
  await db.exec("UPDATE sessions SET mfa_at = ? WHERE scope = 'staff'", [Date.now() - (session.STEPUP_MINUTES + 1) * 60_000])
  assert.equal(await session.stepUpOk(), false)
  await session.markStepUp()
  assert.equal(await session.stepUpOk(), true)
})

test('markStepUp only touches the current session', async () => {
  jar.clear()
  await session.startSession('staff', 'boss@example.com') // other browser
  const other = jar.get('ile_staff')!
  jar.clear()
  await session.startSession('staff', 'boss@example.com') // this browser
  await session.markStepUp()
  assert.equal(await session.stepUpOk(), true)
  jar.set('ile_staff', other)
  assert.equal(await session.stepUpOk(), false)
})

test('no session, a garbage cookie, or a family session never counts', async () => {
  jar.clear()
  assert.equal(await session.stepUpOk(), false)
  jar.set('ile_staff', 'not-a-session')
  assert.equal(await session.stepUpOk(), false)
  jar.clear()
  await session.startSession('family', 'mum@example.com', { mfa: true })
  jar.set('ile_staff', jar.get('ile_portal')!) // a family session id presented as a staff cookie
  assert.equal(await session.stepUpOk(), false)
})

test('when the authenticator is switched off (test site), nothing is held back', async () => {
  process.env.PORTAL_STAFF_MFA = 'off'
  jar.clear()
  assert.equal(await session.stepUpOk(), true)
  delete process.env.PORTAL_STAFF_MFA
})

test('which uploads count as medical or identity records', () => {
  const trip = { forms: [{ id: 'f1', checklistKey: 'physician' }, { id: 'f2', checklistKey: 'agreement' }, { id: 'f3' }] } as never
  const sensitive = (u: { kind: string; formId?: string }) => store.isSensitiveUpload(u, trip)
  assert.equal(sensitive({ kind: 'passport' }), true)
  assert.equal(sensitive({ kind: 'insurance' }), true)
  assert.equal(sensitive({ kind: 'other' }), true)
  assert.equal(sensitive({ kind: 'form', formId: 'f1' }), true) // physician's form
  assert.equal(sensitive({ kind: 'form', formId: 'f2' }), false) // signed agreement
  assert.equal(sensitive({ kind: 'form', formId: 'f3' }), false)
  assert.equal(sensitive({ kind: 'photo' }), false)
})

test('the access log: entries are stored encrypted and read back newest first', async () => {
  await audit.audit('a@example.com', 'first thing', 'Maeve', 'detail one')
  await new Promise((r) => setTimeout(r, 5))
  await audit.audit('b@example.com', 'second thing')
  const log = await audit.recentAudit(10)
  assert.deepEqual(log.slice(0, 2).map((l) => l.action), ['second thing', 'first thing'])
  const [raw] = await db.rows<{ data: Buffer }>('SELECT data FROM audit_log ORDER BY id LIMIT 1')
  assert.ok(raw.data.subarray(0, 7).toString() === 'ILEENC1')
  assert.ok(!raw.data.toString('latin1').includes('Maeve'))
})

test('auditOnce: a flood of the same blocked event writes one entry per window', async () => {
  for (let i = 0; i < 25; i++) await audit.auditOnce('flood:x@example.com', 'x@example.com', 'sign-in blocked', undefined, '1.2.3.4')
  await audit.auditOnce('flood:y@example.com', 'y@example.com', 'sign-in blocked')
  const log = (await audit.recentAudit(100)).filter((l) => l.action === 'sign-in blocked')
  assert.equal(log.filter((l) => l.email === 'x@example.com').length, 1)
  assert.equal(log.filter((l) => l.email === 'y@example.com').length, 1)
})
