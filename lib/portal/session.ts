import 'server-only'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { read, update, emailsFor, isActive } from './store'
import type { Enrollment } from './types'

// Passwordless sign-in for two completely separate areas:
//   family — /portal/  for parents, guardians and students on an enrollment
//   staff  — /staff/   for the emails listed in PORTAL_ADMINS
// Each has its own sign-in page, its own one-time links and its own session
// cookie, so a family session can never open a staff page and vice versa.
// A link (valid 30 minutes, single use) is emailed; opening it sets a signed
// HTTP-only cookie (30 days for families, 12 hours for staff).
//
// Server environment:
//   PORTAL_SECRET   long random string used to sign session cookies (required in production)
//   PORTAL_ADMINS   comma-separated staff emails allowed into /staff/

export type Scope = 'family' | 'staff'

const COOKIE: Record<Scope, string> = { family: 'ile_portal', staff: 'ile_staff' }
const SESSION_HOURS: Record<Scope, number> = { family: 30 * 24, staff: 12 }
const LOGIN_PATH: Record<Scope, string> = { family: '/login/', staff: '/login/?as=staff' }
const LINK_MINUTES = 30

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

/** May this email sign in to this area? */
export async function allowed(scope: Scope, email: string) {
  if (scope === 'staff') return isAdmin(email)
  const data = await read()
  return data.enrollments.some((e) => isFamilyOf(email, e))
}

/** Creates a one-time sign-in token and returns the raw token. */
export async function createLoginToken(scope: Scope, email: string, minutes = LINK_MINUTES) {
  const raw = randomBytes(32).toString('base64url')
  const now = Date.now()
  await update((d) => {
    d.tokens = d.tokens.filter((t) => t.exp > now)
    d.tokens.push({ hash: sha(raw), email, exp: now + minutes * 60_000, scope })
  })
  return raw
}

/** Consumes a token for this area; returns its email if valid. Each token works once. */
export async function consumeLoginToken(scope: Scope, raw: string): Promise<string | null> {
  const h = sha(raw)
  const now = Date.now()
  return update((d) => {
    const t = d.tokens.find((x) => x.hash === h)
    d.tokens = d.tokens.filter((x) => x.hash !== h && x.exp > now)
    return t && t.exp > now && (t.scope ?? 'family') === scope ? t.email : null
  })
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
  // Staff access ends the moment an email is removed from PORTAL_ADMINS.
  if (scope === 'staff' && !isAdmin(email)) return null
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
