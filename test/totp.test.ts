import { test } from 'node:test'
import assert from 'node:assert/strict'
import { codeAt, checkCode, base32Encode, base32Decode, newSecret, otpauthUrl, newRecoveryCodes, hashRecovery } from '../lib/portal/totp'

// RFC 6238 test secret: the ASCII string "12345678901234567890".
const RFC = base32Encode(Buffer.from('12345678901234567890'))

test('matches the RFC 6238 test vectors (last 6 digits)', () => {
  assert.equal(codeAt(RFC, Math.floor(59 / 30)), '287082')
  assert.equal(codeAt(RFC, Math.floor(1111111109 / 30)), '081804')
  assert.equal(codeAt(RFC, Math.floor(20000000000 / 30)), '353130')
})

test('base32 round-trips', () => {
  const s = newSecret()
  assert.equal(base32Encode(base32Decode(s)), s)
  assert.equal(s.length, 32)
})

test('accepts the current code and one step of drift, nothing else', () => {
  const now = 1111111109 * 1000
  const step = Math.floor(now / 30000)
  assert.equal(checkCode(RFC, codeAt(RFC, step), 0, now), step)
  assert.equal(checkCode(RFC, codeAt(RFC, step - 1), 0, now), step - 1)
  assert.equal(checkCode(RFC, codeAt(RFC, step + 1), 0, now), step + 1)
  assert.equal(checkCode(RFC, codeAt(RFC, step + 2), 0, now), null)
  assert.equal(checkCode(RFC, codeAt(RFC, step - 2), 0, now), null)
  assert.equal(checkCode(RFC, '12345', 0, now), null)
})

test('a code that was already used is refused', () => {
  const now = 1111111109 * 1000
  const step = Math.floor(now / 30000)
  assert.equal(checkCode(RFC, codeAt(RFC, step), step, now), null)
})

test('otpauth URL and recovery codes', () => {
  assert.match(otpauthUrl('a@b.org', RFC), /^otpauth:\/\/totp\/ILE%20Portal%3Aa%40b\.org\?secret=/)
  const codes = newRecoveryCodes()
  assert.equal(new Set(codes).size, 8)
  assert.equal(hashRecovery(codes[0]), hashRecovery(codes[0].toUpperCase().replace('-', ' ')))
})
