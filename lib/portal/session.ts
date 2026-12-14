import 'server-only'
import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'crypto'
import { promisify } from 'util'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { read, emailsFor, isActive } from './store'
import { rows, exec, transaction, type RowDataPacket } from './db'
import { testMode } from './testmode'
import type { Enrollment, PortalData, StaffAccount } from './types'

// Sign-in for two completely separate areas:
//   family — /portal/  parents, guardians and students on an accepted enrollment.
//            No password: a 6-digit code is emailed (15 minutes, 5 tries, newest
//            code only). Emails we send families can also carry a one-time link.
//   staff  — /staff/   email and password, then a code from an authenticator app.
//            Only emails in PORTAL_ADMINS or added on Staff logins can create a
//            password, through a one-time emailed link.
//
// Each area has its own session cookie. The cookie is a random id; the session itself
// is a row in the database, so it can be ended at any time (sign out, sign out of all
// devices, password change, removal). Sessions also end after sitting idle.
//
// Server environment:
//   PORTAL_SECRET   long random string used to sign sign-in codes (required in production)
//   PORTAL_ADMINS   comma-separated owner emails: always allowed into /staff/, can't be removed

export type Scope = 'family' | 'staff'

const COOKIE: Record<Scope, string> = process.env.NODE_ENV === 'production'
  ? { family: '__Host-ile_portal', staff: '__Host-ile_staff' }
  : { family: 'ile_portal', staff: 'ile_staff' }
const SESSION_HOURS: Record<Scope, number> = { family: 30 * 24, staff: 12 }
const IDLE_HOURS: Record<Scope, number> = { family: 14 * 24, staff: 2 }
const MAX_SESSIONS = 10 // per person and area; the oldest signs out first
const LOGIN_PATH: Record<Scope, string> = { family: '/login/', staff: '/login/?as=staff' }
const LINK_MINUTES = 30
const CODE_MINUTES = 15
const CODE_TRIES = 5
export const MIN_PASSWORD = 10

/** Does staff sign-in need an authenticator code? Not on the test site, where nobody has a real phone set up. */
export const mfaRequired = () => !testMode() && process.env.PORTAL_STAFF_MFA !== 'off'

/** How long after an authenticator check staff can open medical and passport records without another. */
export const STEPUP_MINUTES = Number(process.env.PORTAL_STEPUP_MINUTES) || 15

type TokenScope = 'family' | 'staff-setup' | 'staff-mfa'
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

export const staffAccount = (data: PortalData, email: string): StaffAccount | undefined => (data.staff ?? []).find((a) => a.email === email)

const onStaff = (data: PortalData, email: string) => isAdmin(email) || !!staffAccount(data, email)

/** Owners (PORTAL_ADMINS, or promoted by an owner) manage staff logins and permanently delete students. */
export const isOwner = (data: PortalData, email: string) => isAdmin(email) || staffAccount(data, email)?.role === 'owner'

/** May this email sign in to this area? */
export async function allowed(scope: Scope, email: string) {
  const data = await read()
  if (scope === 'staff') return onStaff(data, email)
  return data.enrollments.some((e) => isFamilyOf(email, e))
}

// ── One-time tokens: emailed sign-in links, staff password links, half-finished staff sign-ins ──

/** Creates a one-time token and returns the raw value (only its hash is stored). */
export async function createLoginToken(scope: TokenScope, email: string, minutes = LINK_MINUTES, meta?: Record<string, unknown>) {
  const raw = randomBytes(32).toString('base64url')
  const now = Date.now()
  await exec('DELETE FROM auth_tokens WHERE exp < ?', [now])
  await exec('INSERT INTO auth_tokens (hash, email, scope, exp, meta) VALUES (?, ?, ?, ?, ?)', [sha(raw), email, scope, now + minutes * 60_000, meta ? JSON.stringify(meta) : null])
  return raw
}

type TokenRow = { email: string; scope: string; exp: number; meta: string | null }

/** Consumes a token for this area; returns its email if valid. Each token works once. */
export async function consumeLoginToken(scope: TokenScope, raw: string): Promise<string | null> {
  const h = sha(raw)
  return transaction(async (conn) => {
    const [found] = await conn.query<(TokenRow & RowDataPacket)[]>('SELECT email, scope, exp, meta FROM auth_tokens WHERE hash = ? FOR UPDATE', [h])
    const t = found[0]
    if (!t) return null
    await conn.query('DELETE FROM auth_tokens WHERE hash = ?', [h])
    return t.exp > Date.now() && t.scope === scope ? t.email : null
  })
}

/** Is this token still good? Doesn't use it up, so email scanners opening a link can't spoil it. */
export async function peekLoginToken(scope: TokenScope, raw: string) {
  const r = await rows<TokenRow>('SELECT email, scope, exp, meta FROM auth_tokens WHERE hash = ?', [sha(raw)])
  return !!r[0] && r[0].exp > Date.now() && r[0].scope === scope
}

// ── The half-finished staff sign-in: password accepted, authenticator code still to come ──

const MFA_MINUTES = 10
const MFA_TRIES = 5
export type MfaPending = { email: string; secret?: string; finish?: boolean }

export const createMfaToken = (email: string, secretToEnroll?: string) =>
  createLoginToken('staff-mfa', email, MFA_MINUTES, { tries: 0, ...(secretToEnroll ? { secret: secretToEnroll } : {}) })

export async function readMfaToken(raw: string): Promise<MfaPending | null> {
  const r = await rows<TokenRow>('SELECT email, scope, exp, meta FROM auth_tokens WHERE hash = ?', [sha(raw)])
  const t = r[0]
  if (!t || t.scope !== 'staff-mfa' || t.exp <= Date.now()) return null
  const meta = JSON.parse(t.meta || '{}') as { tries?: number; secret?: string; finish?: boolean }
  return (meta.tries ?? 0) >= MFA_TRIES ? null : { email: t.email, secret: meta.secret, finish: meta.finish }
}

/** Counts a wrong code against this sign-in; after five the sign-in has to start over. */
export async function failMfaToken(raw: string) {
  const h = sha(raw)
  await transaction(async (conn) => {
    const [found] = await conn.query<({ meta: string | null } & RowDataPacket)[]>('SELECT meta FROM auth_tokens WHERE hash = ? FOR UPDATE', [h])
    if (!found[0]) return
    const meta = JSON.parse(found[0].meta || '{}') as { tries?: number }
    meta.tries = (meta.tries ?? 0) + 1
    if (meta.tries >= MFA_TRIES) await conn.query('DELETE FROM auth_tokens WHERE hash = ?', [h])
    else await conn.query('UPDATE auth_tokens SET meta = ? WHERE hash = ?', [JSON.stringify(meta), h])
  })
}

/** The authenticator is set up and the recovery codes are on screen; the sign-in completes when they say they've saved them. */
export const markMfaFinish = (raw: string) =>
  exec("UPDATE auth_tokens SET meta = ?, exp = ? WHERE hash = ? AND scope = 'staff-mfa'", [JSON.stringify({ finish: true, tries: 0 }), Date.now() + 30 * 60_000, sha(raw)])

export const dropToken = (raw: string) => exec('DELETE FROM auth_tokens WHERE hash = ?', [sha(raw)])

// ── Family sign-in codes ──

const codeHash = (email: string, code: string) => sign(`code|${email}|${code}`)

/** Makes a fresh 6-digit code for this email, replacing any earlier one, and returns it. */
export async function createLoginCode(email: string) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await exec(
    'REPLACE INTO login_codes (email, hash, exp, tries) VALUES (?, ?, ?, 0)',
    [email, codeHash(email, code), Date.now() + CODE_MINUTES * 60_000],
  )
  return code
}

/** True if this is the right code. A code works once and is thrown away after too many wrong tries. */
export async function consumeLoginCode(email: string, code: string) {
  return transaction(async (conn) => {
    const [found] = await conn.query<({ hash: string; exp: number; tries: number } & RowDataPacket)[]>(
      'SELECT hash, exp, tries FROM login_codes WHERE email = ? FOR UPDATE', [email])
    const c = found[0]
    if (!c || c.exp <= Date.now()) return false
    const want = Buffer.from(c.hash)
    const got = Buffer.from(codeHash(email, code))
    const right = want.length === got.length && timingSafeEqual(want, got)
    if (right || c.tries + 1 >= CODE_TRIES) await conn.query('DELETE FROM login_codes WHERE email = ?', [email])
    else await conn.query('UPDATE login_codes SET tries = tries + 1 WHERE email = ?', [email])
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
  const hash = onStaff(data, email) ? staffAccount(data, email)?.passwordHash : undefined
  const right = await passwordMatches(password, hash ?? NO_PASSWORD)
  return !!hash && right
}

// ── Sessions ──

async function userAgent() {
  try { return ((await headers()).get('user-agent') ?? '').slice(0, 200) } catch { return '' }
}

/** `mfa` says the person has just passed an authenticator check (staff sign-in), which also opens sensitive records for a while. */
export async function startSession(scope: Scope, email: string, opts: { mfa?: boolean } = {}) {
  const id = randomBytes(32).toString('base64url')
  const now = Date.now()
  const expires = now + SESSION_HOURS[scope] * 3_600_000
  await exec('DELETE FROM sessions WHERE expires < ?', [now])
  await exec('INSERT INTO sessions (id, scope, email, created, last_seen, expires, ua, mfa_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [sha(id), scope, email, now, now, expires, await userAgent(), opts.mfa ? now : 0])
  // Keep a person to a sensible number of signed-in browsers.
  await exec(
    `DELETE FROM sessions WHERE scope = ? AND email = ? AND id NOT IN (
       SELECT id FROM (SELECT id FROM sessions WHERE scope = ? AND email = ? ORDER BY created DESC LIMIT ?) keep)`,
    [scope, email, scope, email, MAX_SESSIONS],
  )
  ;(await cookies()).set(COOKIE[scope], id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_HOURS[scope] * 3600,
  })
}

/** Signs out this browser. */
export async function endSession(scope: Scope) {
  const jar = await cookies()
  const v = jar.get(COOKIE[scope])?.value
  if (v) await exec('DELETE FROM sessions WHERE id = ?', [sha(v)])
  jar.delete(COOKIE[scope])
}

/** Signs this person out everywhere (every browser and device). Returns how many sessions ended. */
export async function revokeSessions(email: string, scope?: Scope) {
  const r = scope
    ? await exec('DELETE FROM sessions WHERE email = ? AND scope = ?', [email, scope])
    : await exec('DELETE FROM sessions WHERE email = ?', [email])
  return r.affectedRows
}

/** The signed-in email for this area, or null. */
export async function sessionEmail(scope: Scope): Promise<string | null> {
  const v = (await cookies()).get(COOKIE[scope])?.value
  if (!v || !/^[\w-]{43}$/.test(v)) return null
  const id = sha(v)
  const r = await rows<{ email: string; last_seen: number; expires: number }>('SELECT email, last_seen, expires FROM sessions WHERE id = ? AND scope = ?', [id, scope])
  const s = r[0]
  if (!s) return null
  const now = Date.now()
  if (s.expires < now || now - s.last_seen > IDLE_HOURS[scope] * 3_600_000) {
    await exec('DELETE FROM sessions WHERE id = ?', [id])
    return null
  }
  // Staff access ends the moment someone is removed.
  if (scope === 'staff' && !onStaff(await read(), s.email)) {
    await revokeSessions(s.email, 'staff')
    return null
  }
  if (now - s.last_seen > 5 * 60_000) await exec('UPDATE sessions SET last_seen = ? WHERE id = ?', [now, id])
  return s.email
}

// ── Step-up: medical and passport records ──
//
// Staff sign in with a password and an authenticator code, which opens everything for 15 minutes.
// After that, medical details, passport scans, insurance cards, physician's forms and the travel
// roster ask for a fresh authenticator code, so an unattended or stolen session can't read them.

const STEPUP_MS = () => STEPUP_MINUTES * 60_000

async function staffSessionId(): Promise<string | null> {
  const v = (await cookies()).get(COOKIE.staff)?.value
  return v && /^[\w-]{43}$/.test(v) ? sha(v) : null
}

/** Has this staff session passed an authenticator check recently enough to open sensitive records? */
export async function stepUpOk(): Promise<boolean> {
  if (!mfaRequired()) return true
  const id = await staffSessionId()
  if (!id) return false
  const r = await rows<{ mfa_at: number }>("SELECT mfa_at FROM sessions WHERE id = ? AND scope = 'staff'", [id])
  return !!r[0] && Number(r[0].mfa_at) > Date.now() - STEPUP_MS()
}

/** Records a fresh authenticator check on this staff session. */
export async function markStepUp() {
  const id = await staffSessionId()
  if (id) await exec("UPDATE sessions SET mfa_at = ? WHERE id = ? AND scope = 'staff'", [Date.now(), id])
}

/** Only ever send people back to somewhere inside the staff area (or a document), never off-site. */
export function safeNext(next: string | undefined | null, fallback = '/staff/') {
  const n = String(next ?? '')
  return /^\/(staff|portal\/file)\//.test(n) && !n.includes('//') && !n.includes('\\') && !/[\r\n]/.test(n) ? n : fallback
}

/** After family sign-in: back to the form or page an email linked to, never anywhere else. */
export const familyNext = (next: string | undefined | null) =>
  /^\/portal\/(forms\/[a-z]+|medical|documents)\/$/.test(String(next ?? '')) ? String(next) : '/portal/'

export const stepUpHref = (next: string) => `/staff/verify/?next=${encodeURIComponent(next)}`

/** For pages and routes that show sensitive records: send staff to the authenticator check first if it's been a while. */
export async function requireStepUp(next: string) {
  if (!(await stepUpOk())) redirect(stepUpHref(next))
}

/** For family pages: the signed-in family email, or a redirect to the family sign-in page. */
export async function requireFamily(next?: string) {
  const email = await sessionEmail('family')
  if (!email) redirect(next ? `${LOGIN_PATH.family}?next=${encodeURIComponent(next)}` : LOGIN_PATH.family)
  return email
}

/** For staff pages: the signed-in staff email, or a redirect to the staff sign-in page. */
export async function requireStaff() {
  const email = await sessionEmail('staff')
  if (!email) redirect(LOGIN_PATH.staff)
  return email
}

/** For owner-only pages and actions. Other staff are sent back to the dashboard. */
export async function requireOwner() {
  const email = await requireStaff()
  if (!isOwner(await read(), email)) redirect('/staff/?err=' + encodeURIComponent('Only an owner can do that.'))
  return email
}

/** Is this family email on this (accepted) student's enrollment? Withdrawing a student ends their family's access straight away. */
export const isFamilyOf = (email: string, e: Enrollment) => isActive(e) && emailsFor(e).includes(email)
