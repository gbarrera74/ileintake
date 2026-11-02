import 'server-only'
import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'crypto'
import { promisify } from 'util'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { read, update, emailsFor, isActive } from './store'
import type { Enrollment, LoginToken, PortalData } from './types'

// Sign-in for two completely separate areas:
//   family — /portal/  parents, guardians and students on an accepted enrollment.
//            No password: a 6-digit code is emailed (15 minutes, 5 tries, newest
//            code only). Emails we send families can also carry a one-time link.
//   staff  — /staff/   email and password. Only emails in PORTAL_ADMINS or added on
//            Staff logins can create a password, through a one-time emailed link.
// Each has its own session cookie (30 days for families, 12 hours for staff), so a
// family session can never open a staff page and vice versa.
//
// Server environment:
//   PORTAL_SECRET   long random string used to sign session cookies (required in production)
//   PORTAL_ADMINS   comma-separated owner emails: always allowed into /staff/, can't be removed

export type Scope = 'family' | 'staff'

const COOKIE: Record<Scope, string> = { family: 'ile_portal', staff: 'ile_staff' }
const SESSION_HOURS: Record<Scope, number> = { family: 30 * 24, staff: 12 }
const LOGIN_PATH: Record<Scope, string> = { family: '/login/', staff: '/login/?as=staff' }
const LINK_MINUTES = 30
const CODE_MINUTES = 15
const CODE_TRIES = 5
export const MIN_PASSWORD = 10

type TokenScope = NonNullable<LoginToken['scope']>
const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>

function secret() {
  const s = process.env.PORTAL_SECRET
  if (s) return s
  if (process.env.NODE_ENV === 'production') throw new Error('PORTAL_SECRET is not set')
  return 'dev-only-portal-secret'
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex')
const sign = (s: string) => createHmac('sha256', secret()).update(s).digest('base64url')

export const normEmail = (e: string) => e.trim().toLowerCase()

export const adminEmails = () =>
  (process.env.PORTAL_ADMINS || '').split(',').map(normEmail).filter(Boolean)

export const isAdmin = (email: string) => adminEmails().includes(email)

const onStaff = (data: PortalData, email: string) => isAdmin(email) || (data.staff ?? []).some((a) => a.email === email)

/** May this email sign in to this area? */
export async function allowed(scope: Scope, email: string) {
  const data = await read()
  if (scope === 'staff') return onStaff(data, email)
  return data.enrollments.some((e) => isFamilyOf(email, e))
}

/** Creates a one-time sign-in token and returns the raw token. */
export async function createLoginToken(scope: TokenScope, email: string, minutes = LINK_MINUTES) {
  const raw = randomBytes(32).toString('base64url')
  const now = Date.now()
  await update((d) => {
    d.tokens = d.tokens.filter((t) => t.exp > now)
    d.tokens.push({ hash: sha(raw), email, exp: now + minutes * 60_000, scope })
  })
  return raw
}

/** Consumes a token for this area; returns its email if valid. Each token works once. */
export async function consumeLoginToken(scope: TokenScope, raw: string): Promise<string | null> {
  const h = sha(raw)
  const now = Date.now()
  return update((d) => {
    const t = d.tokens.find((x) => x.hash === h)
    d.tokens = d.tokens.filter((x) => x.hash !== h && x.exp > now)
    return t && t.exp > now && (t.scope ?? 'family') === scope ? t.email : null
  })
}

/** Is this token still good? Doesn't use it up, so email scanners opening a link can't spoil it. */
export async function peekLoginToken(scope: TokenScope, raw: string) {
  const h = sha(raw)
  const t = (await read()).tokens.find((x) => x.hash === h)
  return !!t && t.exp > Date.now() && (t.scope ?? 'family') === scope
}

// ── Family sign-in codes ──

const codeHash = (email: string, code: string) => sign(`code|${email}|${code}`)

/** Makes a fresh 6-digit code for this email, replacing any earlier one, and returns it. */
export async function createLoginCode(email: string) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  const now = Date.now()
  await update((d) => {
    d.loginCodes = (d.loginCodes ?? []).filter((c) => c.exp > now && c.email !== email)
    d.loginCodes.push({ email, hash: codeHash(email, code), exp: now + CODE_MINUTES * 60_000, tries: 0 })
  })
  return code
}

/** True if this is the right code. A code works once and is thrown away after too many wrong tries. */
export async function consumeLoginCode(email: string, code: string) {
  const now = Date.now()
  return update((d) => {
    const c = (d.loginCodes ?? []).find((x) => x.email === email && x.exp > now)
    if (!c) return false
    const right = c.hash === codeHash(email, code)
    c.tries += 1
    if (right || c.tries >= CODE_TRIES) d.loginCodes = d.loginCodes!.filter((x) => x !== c)
    return right
  })
}

// ── Staff passwords ──

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64url')}.${(await scrypt(password, salt, 64)).toString('base64url')}`
}

async function passwordMatches(password: string, stored: string) {
  const [salt, want] = stored.split('.')
  const got = await scrypt(password, Buffer.from(salt, 'base64url'), 64)
  return timingSafeEqual(got, Buffer.from(want, 'base64url'))
}

// Checked when an email has no password, so a wrong email takes as long as a wrong password.
const NO_PASSWORD = `${'A'.repeat(22)}.${'A'.repeat(86)}`

/** Does this staff email and password match? */
export async function checkStaffPassword(email: string, password: string) {
  const data = await read()
  const hash = onStaff(data, email) ? data.staff?.find((a) => a.email === email)?.passwordHash : undefined
  const right = await passwordMatches(password, hash ?? NO_PASSWORD)
  return !!hash && right
}

export async function startSession(scope: Scope, email: string) {
  const exp = Date.now() + SESSION_HOURS[scope] * 3_600_000
  const body = Buffer.from(`${scope}|${email}|${exp}`).toString('base64url')
  ;(await cookies()).set(COOKIE[scope], `${body}.${sign(body)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS[scope] * 3600,
  })
}

export async function endSession(scope: Scope) {
  ;(await cookies()).delete(COOKIE[scope])
}

/** The signed-in email for this area, or null. */
export async function sessionEmail(scope: Scope): Promise<string | null> {
  const v = (await cookies()).get(COOKIE[scope])?.value
  if (!v) return null
  const [body, sig] = v.split('.')
  if (!body || !sig) return null
  const want = Buffer.from(sign(body))
  const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  const [s, email, exp] = Buffer.from(body, 'base64url').toString().split('|')
  if (s !== scope || !email || Number(exp) < Date.now()) return null
  if (scope === 'staff') {
    // Staff access ends the moment someone is removed, and changing a password signs out older sessions.
    const data = await read()
    if (!onStaff(data, email)) return null
    const changed = data.staff?.find((a) => a.email === email)?.passwordChangedAt ?? 0
    if (Number(exp) - SESSION_HOURS.staff * 3_600_000 < changed) return null
  }
  return email
}

/** For family pages: the signed-in family email, or a redirect to the family sign-in page. */
export async function requireFamily() {
  const email = await sessionEmail('family')
  if (!email) redirect(LOGIN_PATH.family)
  return email
}

/** For staff pages: the signed-in staff email, or a redirect to the staff sign-in page. */
export async function requireStaff() {
  const email = await sessionEmail('staff')
  if (!email) redirect(LOGIN_PATH.staff)
  return email
}

/** Is this family email on this (accepted) student's enrollment? Withdrawing a student ends their family's access straight away. */
export const isFamilyOf = (email: string, e: Enrollment) => isActive(e) && emailsFor(e).includes(email)
