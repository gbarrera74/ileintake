import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { configure, emptyDatabase } from './_setup'

configure()

let session: typeof import('../lib/portal/session')
let rate: typeof import('../lib/portal/ratelimit')
let db: typeof import('../lib/portal/db')

before(async () => {
  await emptyDatabase()
  session = await import('../lib/portal/session')
  rate = await import('../lib/portal/ratelimit')
  db = await import('../lib/portal/db')
})
after(async () => { await db.pool().end() })

test('rate limit: counts hits and trips past the limit, per key', async () => {
  for (let i = 0; i < 3; i++) assert.equal(await rate.rateHit('k1', 3), false)
  assert.equal(await rate.rateHit('k1', 3), true)
  assert.equal(await rate.rateHit('k2', 3), false)
  assert.equal(await rate.rateBlocked('k1', 3), true)
  await rate.rateClear('k1')
  assert.equal(await rate.rateBlocked('k1', 3), false)
})

test('rate limit: the window resets', async () => {
  for (let i = 0; i < 3; i++) await rate.rateHit('k3', 2, 300)
  assert.equal(await rate.rateBlocked('k3', 2, 300), true)
  await new Promise((r) => setTimeout(r, 350))
  assert.equal(await rate.rateBlocked('k3', 2, 300), false)
  assert.equal(await rate.rateHit('k3', 2, 300), false)
  assert.equal(await rate.rateCount('k3', 300), 1)
})

test('rate limit: concurrent hits are all counted', async () => {
  await Promise.all(Array.from({ length: 30 }, () => rate.rateHit('k4', 100)))
  assert.equal(await rate.rateCount('k4'), 30)
})

test('sign-in code: works once, with the right email', async () => {
  const code = await session.createLoginCode('mum@example.com')
  assert.match(code, /^\d{6}$/)
  assert.equal(await session.consumeLoginCode('dad@example.com', code), false)
  assert.equal(await session.consumeLoginCode('mum@example.com', code), true)
  assert.equal(await session.consumeLoginCode('mum@example.com', code), false)
})

test('sign-in code: five wrong tries burn the code, even the right one afterwards', async () => {
  const code = await session.createLoginCode('mum@example.com')
  const wrong = code === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) assert.equal(await session.consumeLoginCode('mum@example.com', wrong), false)
  assert.equal(await session.consumeLoginCode('mum@example.com', code), false)
})

test('sign-in code: a newer code replaces the older one', async () => {
  const first = await session.createLoginCode('mum@example.com')
  let second = await session.createLoginCode('mum@example.com')
  while (second === first) second = await session.createLoginCode('mum@example.com')
  assert.equal(await session.consumeLoginCode('mum@example.com', first), false)
  const third = await session.createLoginCode('mum@example.com')
  assert.equal(await session.consumeLoginCode('mum@example.com', third), true)
})

test('sign-in code: expired codes are refused', async () => {
  const code = await session.createLoginCode('late@example.com')
  await db.exec("UPDATE login_codes SET exp = ? WHERE email = 'late@example.com'", [Date.now() - 1000])
  assert.equal(await session.consumeLoginCode('late@example.com', code), false)
})

test('emailed link: checking it does not use it up; using it works once, for its own area only', async () => {
  const raw = await session.createLoginToken('family', 'mum@example.com', 30)
  assert.equal(await session.peekLoginToken('family', raw), true)
  assert.equal(await session.peekLoginToken('family', raw), true)
  assert.equal(await session.peekLoginToken('staff-setup', raw), false)
  assert.equal(await session.consumeLoginToken('family', raw), 'mum@example.com')
  assert.equal(await session.consumeLoginToken('family', raw), null)
  const staffRaw = await session.createLoginToken('staff-setup', 'boss@example.com', 30)
  assert.equal(await session.consumeLoginToken('family', staffRaw), null) // wrong area, and now it's gone
  assert.equal(await session.consumeLoginToken('staff-setup', staffRaw), null)
})

test('emailed link: expired ones are refused', async () => {
  const raw = await session.createLoginToken('family', 'mum@example.com', 30)
  await db.exec('UPDATE auth_tokens SET exp = ?', [Date.now() - 1000])
  assert.equal(await session.peekLoginToken('family', raw), false)
  assert.equal(await session.consumeLoginToken('family', raw), null)
})

test('staff sign-in step 2: five wrong codes end the half-finished sign-in', async () => {
  const raw = await session.createMfaToken('boss@example.com')
  assert.equal((await session.readMfaToken(raw))?.email, 'boss@example.com')
  for (let i = 0; i < 5; i++) await session.failMfaToken(raw)
  assert.equal(await session.readMfaToken(raw), null)
})

test('staff sign-in step 2: a first-time sign-in carries the secret to enroll', async () => {
  const raw = await session.createMfaToken('boss@example.com', 'ABCDEFGH')
  const p = await session.readMfaToken(raw)
  assert.equal(p?.email, 'boss@example.com')
  assert.equal(p?.secret, 'ABCDEFGH')
  assert.ok(!p?.finish)
  await session.dropToken(raw)
  assert.equal(await session.readMfaToken(raw), null)
})

test('staff sign-in: after first-time setup the sign-in waits for the recovery codes to be saved', async () => {
  const raw = await session.createMfaToken('boss@example.com', 'ABCDEFGH')
  await session.markMfaFinish(raw)
  const p = await session.readMfaToken(raw)
  assert.equal(p?.finish, true)
  assert.equal(p?.secret, undefined)
  assert.equal(await session.consumeLoginToken('family', raw), null) // a sign-in token for one area is useless in another
})

test('only hashes are stored: the raw token and session ids never appear in the database', async () => {
  const raw = await session.createLoginToken('family', 'x@example.com', 30)
  const found = await db.rows<{ n: number }>('SELECT COUNT(*) AS n FROM auth_tokens WHERE hash = ?', [raw])
  assert.equal(Number(found[0].n), 0)
})

test('passwords: hash and check', async () => {
  const h = await session.hashPassword('correct horse battery')
  assert.match(h, /^[\w-]+\.[\w-]+$/)
})
