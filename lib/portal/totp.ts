import 'server-only'
import { createHmac, randomBytes, createHash, timingSafeEqual } from 'crypto'

// Authenticator-app codes for staff sign-in (RFC 6238: SHA-1, 6 digits, 30-second steps).
// Works with Google Authenticator, Microsoft Authenticator, 1Password, Authy and the like.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const STEP = 30

export function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = ''
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5 }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(s: string): Buffer {
  let bits = 0, value = 0
  const out: number[] = []
  for (const c of s.replace(/[\s=-]/g, '').toUpperCase()) {
    const i = ALPHABET.indexOf(c)
    if (i < 0) throw new Error('not base32')
    value = (value << 5) | i
    bits += 5
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8 }
  }
  return Buffer.from(out)
}

export const newSecret = () => base32Encode(randomBytes(20))

/** The code an authenticator app shows for this secret at `step` (a count of 30-second periods). */
export function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const h = createHmac('sha1', base32Decode(secret)).update(counter).digest()
  const o = h[h.length - 1] & 15
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]
  return String(n % 1_000_000).padStart(6, '0')
}

export const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP)

/**
 * Checks a typed code, allowing one step either side for clock drift. Returns the step it matched
 * (so the caller can refuse to accept the same step twice), or null.
 */
export function checkCode(secret: string, typed: string, afterStep = 0, now = Date.now()): number | null {
  const code = typed.replace(/\D/g, '')
  if (code.length !== 6) return null
  const mid = currentStep(now)
  let found: number | null = null
  for (const step of [mid - 1, mid, mid + 1]) {
    // Compare every candidate so the time taken doesn't reveal which one matched.
    const want = Buffer.from(codeAt(secret, step))
    if (timingSafeEqual(want, Buffer.from(code)) && step > afterStep) found = step
  }
  return found
}

/** The address an authenticator app scans (shown as a QR code) to add the account. */
export const otpauthUrl = (email: string, secret: string, issuer = 'ILE Portal') =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${email}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP}`

// ── Recovery codes: for a lost phone. Each works once. ──

export const newRecoveryCodes = (n = 8) =>
  Array.from({ length: n }, () => {
    const s = randomBytes(5).toString('hex')
    return `${s.slice(0, 5)}-${s.slice(5)}`
  })

export const hashRecovery = (code: string) => createHash('sha256').update(code.toLowerCase().replace(/[^a-z0-9]/g, '')).digest('hex')
