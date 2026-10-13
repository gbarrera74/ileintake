import 'server-only'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { read, update, emailsFor } from './store'
import type { Enrollment } from './types'

// Passwordless sign-in: a family member enters their email, we email a
// single-use link (valid 30 minutes), and opening it sets a signed session
// cookie for 30 days. Only a hash of each link token is stored.
//
// Server environment:
//   PORTAL_SECRET   long random string used to sign session cookies (required in production)
//   PORTAL_ADMINS   comma-separated staff emails who can open /portal/admin/

const COOKIE = 'ile_portal'
const SESSION_DAYS = 30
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

/** True if this email belongs to a guardian or student on any enrollment, or to staff. */
export async function knownEmail(email: string) {
  if (isAdmin(email)) return true
  const data = await read()
  return data.enrollments.some((e) => emailsFor(e).includes(email))
}

/** Creates a one-time sign-in token for `email` and returns the raw token. */
export async function createLoginToken(email: string) {
  const raw = randomBytes(32).toString('base64url')
  const now = Date.now()
  await update((d) => {
    d.tokens = d.tokens.filter((t) => t.exp > now) // drop expired
    d.tokens.push({ hash: sha(raw), email, exp: now + LINK_MINUTES * 60_000 })
  })
  return raw
}

/** Consumes a token; returns its email if valid. Each token works once. */
export async function consumeLoginToken(raw: string): Promise<string | null> {
  const h = sha(raw)
  const now = Date.now()
  return update((d) => {
    const t = d.tokens.find((x) => x.hash === h)
    d.tokens = d.tokens.filter((x) => x.hash !== h && x.exp > now)
    return t && t.exp > now ? t.email : null
  })
}

export async function startSession(email: string) {
  const exp = Date.now() + SESSION_DAYS * 86_400_000
  const body = Buffer.from(`${email}|${exp}`).toString('base64url')
  ;(await cookies()).set(COOKIE, `${body}.${sign(body)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  })
}

export async function endSession() {
  ;(await cookies()).delete(COOKIE)
}

/** The signed-in email, or null. */
export async function sessionEmail(): Promise<string | null> {
  const v = (await cookies()).get(COOKIE)?.value
  if (!v) return null
  const [body, sig] = v.split('.')
  if (!body || !sig) return null
  const want = Buffer.from(sign(body))
  const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  const [email, exp] = Buffer.from(body, 'base64url').toString().split('|')
  if (!email || Number(exp) < Date.now()) return null
  return email
}

/** For pages: the signed-in email, or a redirect to the sign-in page. */
export async function requireEmail() {
  const email = await sessionEmail()
  if (!email) redirect('/portal/login/')
  return email
}

export async function requireAdmin() {
  const email = await requireEmail()
  if (!isAdmin(email)) redirect('/portal/')
  return email
}

/** May this signed-in email see and edit this student's documents? */
export const canAccess = (email: string, e: Enrollment) => isAdmin(email) || emailsFor(e).includes(email)
