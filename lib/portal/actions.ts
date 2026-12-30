'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { PORTAL_ORIGIN } from '@/lib/seo/site'
import { testMode } from './testmode'
import { sampleEnrollments } from './sample'
import QRCode from 'qrcode'
import { update, read, newId, defaultSchedule, depositDueOnAcceptance, applyAdjustments, ADJUST_KINDS, basePriceOf, DEFAULT_CHECKLIST, isActive, syncContracts, tick, balance, money, isoToday, isGuardian } from './store'
import { normEmail, allowed, isAdmin, staffAccount, sessionEmail, mfaRequired, markStepUp, safeNext, familyNext, createLoginToken, consumeLoginToken, createLoginCode, consumeLoginCode, checkStaffPassword, hashPassword, MIN_PASSWORD, startSession, endSession, revokeSessions, requireStaff, requireOwner, requireFamily, isFamilyOf, createMfaToken, readMfaToken, failMfaToken, markMfaFinish, dropToken } from './session'
import { rateHit, rateBlocked, rateClear, HOUR } from './ratelimit'
import { checkCode, newSecret, otpauthUrl, newRecoveryCodes, hashRecovery } from './totp'
import { exec } from './db'
import { removeUpload, removeForm, removeAllUploads } from './files'
import { sendLoginCode, sendStaffPasswordEmail, sendEmail } from './email'
import { buildWelcome, type WelcomeFor } from './welcome'
import { audit, auditOnce } from './audit'
import { editApplication, saveApplication } from './intake'
import { FIELDS, validate, validateEdit } from '@/lib/forms/application'
import { runReminders, sendReminderNow } from './reminders'
import { starterCampaigns, sendCampaignNow, sendCampaignTest, runCampaigns } from './campaigns'
import { stripeEnabled } from './stripe'
import { sendPaymentNotice, sendTestPaymentNotice, payerName } from './paymentNotice'
import { HISTORY, clock, medicalComplete, onlineForm, sectionsFor, validateOnline } from './online'
import { releaseBlocks } from './release'
import type { PaymentMethod, Profile, Donation, Campaign, CampaignAudience, CampaignTrigger } from './types'

/** Public origin for links in emails and Stripe redirects. */
async function origin() {
  if (process.env.NODE_ENV === 'production') return PORTAL_ORIGIN
  const h = await headers()
  return `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const cents = (v: string) => Math.round(parseFloat(v.replace(/[$,\s]/g, '')) * 100) || 0
const isoDate = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')

// ── Sign-in ──

// Sign-in throttles live in the database (ratelimit.ts), so restarts and deploys don't reset them.
// The visitor's address comes from Cloudflare. Apache must only accept traffic from Cloudflare,
// or this header could be forged (see PORTAL.md).
const clientIp = async () => {
  const h = await headers()
  // Through Cloudflare: the visitor's address. Straight to the server: the address that connected to Apache,
  // which Apache adds last in X-Forwarded-For (so unlike the first entry, it can't be forged).
  const forwarded = (h.get('x-forwarded-for') ?? '').split(',').map((x) => x.trim()).filter(Boolean)
  return h.get('cf-connecting-ip') ?? forwarded.at(-1) ?? h.get('x-real-ip') ?? 'unknown'
}
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

export type CodeState = { status: 'idle' | 'code' | 'error'; email?: string; message?: string; testCode?: string }

/** Family sign-in, step 1: email a 6-digit code. */
export async function requestCode(_prev: CodeState, fd: FormData): Promise<CodeState> {
  const email = normEmail(str(fd, 'email'))
  if (!validEmail(email)) return { status: 'error', message: 'Please enter a valid e-mail address.' }
  // Limits are per address and email together, so one stranger can't lock a parent out of asking for a code;
  // a looser per-email cap still stops someone flooding a family's inbox.
  const ip = await clientIp()
  if (await rateHit(`req:${email}:${ip}`, 5) || await rateHit(`req:${email}`, 20, HOUR) || await rateHit(`reqi:${ip}`, 30)) {
    await auditOnce(`reqblock:${email}`, email, 'sign-in code request blocked: too many requests', undefined, ip)
    return { status: 'error', email: str(fd, 'resend') ? email : undefined, message: 'Too many requests. Please wait a few minutes and try again.' }
  }

  // Same answer whether or not the email is on file, so the form can't be used to look people up.
  const sent: CodeState = { status: 'code', email, message: `If ${email} is on an accepted ILE enrollment, a 6-digit code is on its way. Check your inbox (and spam folder).` }
  if (!(await allowed('family', email))) return sent

  const code = await createLoginCode(email)
  await audit(email, 'sign-in code requested', undefined, ip)
  // Test site only: show the code on screen so testers don't need email set up.
  if (testMode()) return { ...sent, message: 'Test site: No e-mail is sent. Your code is below.', testCode: code }

  try {
    await sendLoginCode(email, code)
  } catch (e) {
    console.error('[portal] sign-in code email failed', (e as Error).message)
    return { status: 'error', message: 'We couldn’t send the e-mail just now. Please try again, or call 855-IRISH-LIFE.' }
  }
  return sent
}

export type LoginState = {
  status: 'idle' | 'error' | 'mfa' | 'enroll' | 'recovery'
  message?: string
  /** Staff sign-in, step 2: identifies the half-finished sign-in (password already accepted). */
  mfa?: string
  /** First sign-in with an authenticator: the key to type in, and the same as a QR code. */
  secret?: string
  qr?: string
  /** Recovery codes, shown once. */
  codes?: string[]
}

/** Family sign-in, step 2: swap the code for a session. */
/** Family sign-in, step 2: swap the code for a session. */
export async function verifyCode(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const email = normEmail(str(fd, 'email'))
  const code = str(fd, 'code').replace(/\D/g, '')
  // A new code gets five tries, but asking for new codes must not reset the count of wrong guesses on an email.
  const ip = await clientIp()
  if (await rateHit(`ver:${ip}`, 30) || await rateBlocked(`verfail:${email}`, 10, HOUR)) {
    await auditOnce(`verblock:${email}`, email, 'family sign-in blocked: Too many tries', undefined, ip)
    return { status: 'error', message: 'Too many tries. Please wait a while and try again.' }
  }
  // The email may have stopped being on an accepted enrollment since the code was sent.
  if (code.length !== 6 || !(await consumeLoginCode(email, code)) || !(await allowed('family', email))) {
    await rateHit(`verfail:${email}`, 10, HOUR)
    await audit(email, 'failed family sign-in', undefined, ip)
    return { status: 'error', message: 'That code is wrong or has expired. Check your most recent e-mail, or request a new code.' }
  }
  await rateClear(`verfail:${email}`)
  await startSession('family', email)
  await audit(email, 'family sign-in', undefined, `code · ${ip}`)
  redirect(familyNext(str(fd, 'next')))
}

/** The button on the page an emailed link opens: swap the one-time link for a session. */
export async function continueWithLink(fd: FormData) {
  const ip = await clientIp()
  if (await rateHit(`lnk:${ip}`, 30)) { await auditOnce(`lnkblock:${ip}`, 'unknown', 'e-mailed-link sign-in blocked: Too many tries', undefined, ip); redirect('/login/?expired=1') }
  const raw = str(fd, 't')
  const email = raw ? await consumeLoginToken('family', raw) : null
  if (!email || !(await allowed('family', email))) {
    await audit(email ?? 'unknown', 'failed family sign-in', undefined, `emailed link expired, used or invalid · ${ip}`)
    redirect('/login/?expired=1')
  }
  await startSession('family', email)
  await audit(email, 'family sign-in', undefined, `emailed link · ${ip}`)
  redirect('/portal/')
}

async function finishStaffSignIn(email: string): Promise<never> {
  await update((d) => { const a = staffAccount(d, email); if (a) a.lastSignIn = new Date().toISOString() })
  await startSession('staff', email, { mfa: mfaRequired() })
  await audit(email, 'staff sign-in')
  redirect('/staff/')
}

async function enrolling(email: string, secret: string, token?: string, message?: string): Promise<LoginState> {
  return {
    status: 'enroll', message, secret,
    mfa: token ?? await createMfaToken(email, secret),
    qr: await QRCode.toDataURL(otpauthUrl(email, secret), { margin: 1, width: 220 }),
  }
}

/** Staff sign-in, step 1: email and password. Then an authenticator code (step 2) unless it's the test site. */
export async function staffSignIn(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const email = normEmail(str(fd, 'email'))
  const password = String(fd.get('password') ?? '')
  const ip = await clientIp()
  // Only wrong attempts count (see below), so check without adding one.
  if (await rateBlocked(`pw:${email}`, 5) || await rateBlocked(`pwi:${ip}`, 20)) {
    await auditOnce(`pwblock:${email}`, email, 'staff sign-in blocked: Too many tries', undefined, ip)
    return { status: 'error', message: 'Too many tries. Please wait 15 minutes, or set a new password below.' }
  }
  if (!password || !(await checkStaffPassword(email, password))) {
    await rateHit(`pw:${email}`, 5)
    await rateHit(`pwi:${ip}`, 20)
    await audit(email, 'failed staff sign-in', undefined, `wrong email or password · ${ip}`)
    return { status: 'error', message: 'That e-mail and password don’t match. First time here, or forgot your password? Set one below.' }
  }
  await rateClear(`pw:${email}`)
  if (!mfaRequired()) return finishStaffSignIn(email)
  const account = staffAccount(await read(), email)
  if (account?.totpSecret) return { status: 'mfa', mfa: await createMfaToken(email) }
  return enrolling(email, newSecret())
}

/** Staff sign-in, last step of first-time setup: the recovery codes have been saved, so open the dashboard. */
export async function staffFinishSignIn(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const token = str(fd, 'mfa')
  const pending = await readMfaToken(token)
  if (!pending?.finish) return { status: 'error', message: 'That sign-in timed out. Please sign in again.' }
  await dropToken(token)
  return finishStaffSignIn(pending.email)
}

/**
 * Checks a typed authenticator code (or an unused recovery code) for this Staff member, and uses it up so it
 * can't be replayed. Shared by sign-in and by the check before medical and passport records open.
 */
async function checkSecondFactor(email: string, typed: string): Promise<{ ok: boolean; recovery: boolean }> {
  const account = staffAccount(await read(), email)
  if (!account?.totpSecret) return { ok: false, recovery: false }
  const recoveryHash = hashRecovery(typed)
  const looksLikeRecovery = typed.replace(/[^a-z0-9]/gi, '').length === 10
  const step = looksLikeRecovery ? null : checkCode(account.totpSecret, typed, account.totpLastStep ?? 0)
  const ok = await update((d) => {
    const a = staffAccount(d, email)
    if (!a?.totpSecret) return false
    if (step) {
      if (step <= (a.totpLastStep ?? 0)) return false // that code was just used
      a.totpLastStep = step
      return true
    }
    if (looksLikeRecovery && a.recoveryHashes?.includes(recoveryHash)) {
      a.recoveryHashes = a.recoveryHashes.filter((h) => h !== recoveryHash)
      return true
    }
    return false
  })
  return { ok, recovery: ok && !step }
}

/** Staff: confirm an authenticator code before medical and passport records open (see session.ts → step-up). */
export async function staffStepUp(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const email = await requireStaff()
  const next = safeNext(str(fd, 'next'))
  if (!mfaRequired()) redirect(next)
  const ip = await clientIp()
  if (await rateHit(`mfai:${ip}`, 30) || await rateBlocked(`mfa:${email}`, 10, HOUR)) {
    await audit(email, 'authenticator check blocked: Too many tries', undefined, ip)
    return { status: 'error', message: 'Too many wrong codes. Please wait an hour, or ask an owner to reset your authenticator.' }
  }
  const second = await checkSecondFactor(email, str(fd, 'code'))
  if (!second.ok) {
    await rateHit(`mfa:${email}`, 10, HOUR)
    await audit(email, 'failed authenticator check for medical and passport records', undefined, ip)
    return { status: 'error', message: 'That code didn’t work. Check the code in your app and try again.' }
  }
  await rateClear(`mfa:${email}`)
  await markStepUp()
  await audit(email, 'authenticator check passed for medical and passport records', undefined, second.recovery ? 'used a recovery code' : undefined)
  redirect(next)
}

/** Staff sign-in, step 2: the 6-digit code from the authenticator app (or a recovery code). The first time, this also sets the app up. */
export async function staffVerifyMfa(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const token = str(fd, 'mfa')
  const typed = str(fd, 'code')
  if (await rateHit(`mfai:${await clientIp()}`, 30)) return { status: 'error', message: 'Too many tries. Please wait 15 minutes and sign in again.' }
  const pending = await readMfaToken(token)
  if (!pending) return { status: 'error', message: 'That sign-in timed out. Please sign in again.' }
  const { email } = pending
  if (pending.finish) return { status: 'error', message: 'Please sign in again.' }
  if (await rateBlocked(`mfa:${email}`, 10, HOUR)) return { status: 'error', message: 'Too many wrong codes. Please wait an hour, or ask an owner to reset your authenticator.' }
  const wrong = async (): Promise<LoginState> => {
    await audit(email, 'failed staff sign-in', undefined, 'wrong authenticator code')
    await rateHit(`mfa:${email}`, 10, HOUR)
    await failMfaToken(token)
    const again = await readMfaToken(token)
    if (!again) return { status: 'error', message: 'Too many wrong codes. Please sign in again.' }
    const message = 'That code didn’t work. Check the code in your app and try again.'
    return pending.secret ? enrolling(email, pending.secret, token, message) : { status: 'mfa', mfa: token, message }
  }

  // First sign-in: the code proves the app was set up correctly, then it's saved.
  if (pending.secret) {
    const step = checkCode(pending.secret, typed)
    if (!step) return wrong()
    const codes = newRecoveryCodes()
    const saved = await update((d) => {
      const a = staffAccount(d, email)
      if (!a || a.totpSecret) return false
      a.totpSecret = pending.secret
      a.totpLastStep = step
      a.recoveryHashes = codes.map(hashRecovery)
      a.lastSignIn = new Date().toISOString()
      return true
    })
    if (!saved) return { status: 'error', message: 'Something went wrong. Please sign in again.' }
    // The session starts only once they've confirmed they saved the recovery codes (staffFinishSignIn).
    await markMfaFinish(token)
    await audit(email, 'authenticator set up')
    return { status: 'recovery', codes, mfa: token }
  }

  // Every later sign-in: a code from the app, or one of the recovery codes.
  const second = await checkSecondFactor(email, typed)
  if (!second.ok) return wrong()
  await dropToken(token)
  await rateClear(`mfa:${email}`)
  if (second.recovery) await audit(email, 'staff sign-in', undefined, 'used a recovery code')
  return finishStaffSignIn(email)
}

const PASSWORD_LINK_MINUTES = 60
const INVITE_DAYS = 7

const staffPasswordLink = async (email: string, minutes: number) => `${await origin()}/staff/set-password/?t=${await createLoginToken('staff-setup', email, minutes)}`

export type PasswordLinkState = { status: 'idle' | 'sent' | 'error'; message?: string; testLink?: string }

/** First time or forgot: email a link for creating a password. Only staff emails get one. */
export async function requestStaffPasswordLink(_prev: PasswordLinkState, fd: FormData): Promise<PasswordLinkState> {
  const email = normEmail(str(fd, 'email'))
  if (!validEmail(email)) return { status: 'error', message: 'Please enter a valid e-mail address.' }
  const ip = await clientIp()
  if (await rateHit(`pwl:${email}:${ip}`, 5) || await rateHit(`pwl:${email}`, 10, HOUR) || await rateHit(`pwli:${ip}`, 20)) return { status: 'error', message: 'Too many requests. Please wait a few minutes and try again.' }
  const sent: PasswordLinkState = { status: 'sent', message: `If ${email} is a staff account, a link to set your password is on its way.` }
  if (!(await allowed('staff', email))) return sent
  await audit(email, 'requested Staff password link', undefined, ip)
  const link = await staffPasswordLink(email, PASSWORD_LINK_MINUTES)
  if (testMode()) return { status: 'sent', message: 'Test site: No e-mail is sent. Use the button below.', testLink: link }
  try {
    await sendStaffPasswordEmail(email, link, { invite: false })
  } catch (e) {
    console.error('[portal] Staff password email failed', (e as Error).message)
    return { status: 'error', message: 'We couldn’t send the e-mail just now. Please try again.' }
  }
  return sent
}

/** The page behind the emailed link: save the new password. A new password never signs anyone in by itself: they still need their authenticator code. */
export async function setStaffPassword(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const password = String(fd.get('password') ?? '')
  if (password.length < MIN_PASSWORD) return { status: 'error', message: `Please use at least ${MIN_PASSWORD} characters.` }
  if (password !== String(fd.get('confirm') ?? '')) return { status: 'error', message: 'Those two passwords don’t match.' }
  const email = await consumeLoginToken('staff-setup', str(fd, 't'))
  if (!email || !(await allowed('staff', email))) return { status: 'error', message: 'This link has expired or was already used. Request a new one on the Staff login page.' }
  const passwordHash = await hashPassword(password)
  const now = Date.now()
  await update((d) => {
    d.staff ??= []
    let a = d.staff.find((x) => x.email === email)
    if (!a) { a = { email, addedAt: new Date(now).toISOString(), addedBy: 'PORTAL_ADMINS' }; d.staff.push(a) }
    a.passwordHash = passwordHash
    a.passwordChangedAt = now
  })
  await revokeSessions(email, 'staff') // a new password signs out every older session
  await audit(email, 'set Staff password')
  if (!mfaRequired()) { await startSession('staff', email); redirect('/staff/') }
  redirect('/login/?as=staff&saved=1')
}

// ── Staff logins ──

const teamNote = (q: Record<string, string>) => redirect(`/staff/team/?${new URLSearchParams(q)}`)

async function inviteStaff(email: string, by: string): Promise<Record<string, string>> {
  const link = await staffPasswordLink(email, INVITE_DAYS * 24 * 60)
  if (testMode()) return { testLink: link }
  try {
    await sendStaffPasswordEmail(email, link, { invite: true, days: INVITE_DAYS, invitedBy: by })
    return { done: `Sent ${email} a link to create their password.` }
  } catch (e) {
    console.error('[portal] staff invite email failed', (e as Error).message)
    return { err: `Couldn’t email ${email}. Try Send password link again in a minute.` }
  }
}

/** Gives someone a staff login: they get an email to create their own password. */
export async function addStaff(fd: FormData) {
  const by = await requireOwner()
  const email = normEmail(str(fd, 'email'))
  if (!validEmail(email)) teamNote({ err: 'Please enter a valid e-mail address.' })
  if (await allowed('staff', email)) teamNote({ err: `${email} already has a staff login.` })
  await update((d) => { (d.staff ??= []).push({ email, name: str(fd, 'name') || undefined, addedAt: new Date().toISOString(), addedBy: by }) })
  await audit(by, 'added staff login', email)
  teamNote(await inviteStaff(email, by))
}

export async function sendStaffLink(fd: FormData) {
  const by = await requireOwner()
  const email = normEmail(str(fd, 'email'))
  if (!(await allowed('staff', email))) teamNote({ err: 'That person no longer has a staff login.' })
  await audit(by, 'sent Staff password link', email)
  teamNote(await inviteStaff(email, by))
}

/** Ends someone's staff access straight away. Owners (PORTAL_ADMINS) can only be changed on the server. */
export async function removeStaff(fd: FormData) {
  const by = await requireOwner()
  const email = normEmail(str(fd, 'email'))
  if (email === by) teamNote({ err: 'You can’t remove your own login.' })
  if (isAdmin(email)) teamNote({ err: `${email} is an owner, set on the server. Ask Edwin to remove it from PORTAL_ADMINS.` })
  await update((d) => { d.staff = (d.staff ?? []).filter((a) => a.email !== email) })
  await exec('DELETE FROM auth_tokens WHERE email = ?', [email])
  await revokeSessions(email, 'staff')
  await audit(by, 'removed staff login', email)
  teamNote({ done: `Removed ${email}. Their access has ended.` })
}

/** Owner: someone lost their phone and recovery codes. They set up the authenticator again at their next sign-in. */
export async function resetStaffMfa(fd: FormData) {
  const by = await requireOwner()
  const email = normEmail(str(fd, 'email'))
  const done = await update((d) => {
    const a = staffAccount(d, email)
    if (!a) return false
    a.totpSecret = undefined; a.totpLastStep = undefined; a.recoveryHashes = undefined
    return true
  })
  if (!done) teamNote({ err: 'That person has no staff login yet.' })
  await revokeSessions(email, 'staff')
  await audit(by, 'reset authenticator', email)
  teamNote({ done: `${email} will set up their authenticator app again the next time they sign in.` })
}

/** Owner: make someone an owner (or take it back). Owners set on the server (PORTAL_ADMINS) can't be changed here. */
export async function setStaffRole(fd: FormData) {
  const by = await requireOwner()
  const email = normEmail(str(fd, 'email'))
  const role = str(fd, 'role') === 'owner' ? 'owner' : 'staff'
  if (isAdmin(email)) teamNote({ err: `${email} is an owner set on the server.` })
  if (email === by && role !== 'owner') teamNote({ err: 'You can’t take away your own owner access.' })
  const done = await update((d) => { const a = staffAccount(d, email); if (a) a.role = role; return !!a })
  if (!done) teamNote({ err: 'That person has no staff login yet.' })
  await audit(by, role === 'owner' ? 'made owner' : 'removed owner access', email)
  teamNote({ done: `${email} is now ${role === 'owner' ? 'an owner' : 'regular staff'}.` })
}

export async function signOut() {
  const email = await sessionEmail('family')
  await endSession('family')
  if (email) await audit(email, 'signed out')
  redirect('/login/')
}

/** Family: sign out of every browser and device. */
export async function signOutEverywhere() {
  const email = await requireFamily()
  await revokeSessions(email, 'family')
  await endSession('family')
  await audit(email, 'signed out everywhere')
  redirect('/login/')
}

export async function staffSignOut() {
  const email = await sessionEmail('staff')
  await endSession('staff')
  if (email) await audit(email, 'signed out')
  redirect('/login/?as=staff')
}

// ── Online payment ──

// ── Checks in the mail ──

export type CheckNoticeState = { status: 'idle' | 'done' | 'error'; message?: string }

/** A parent tells the office they've mailed a check (amount and date), so staff know to expect it. */
export async function reportCheckMailed(_prev: CheckNoticeState, fd: FormData): Promise<CheckNoticeState> {
  const email = await requireFamily()
  const id = str(fd, 'id')
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e || !isFamilyOf(email, e) || !e.guardians.some((g) => g.email.toLowerCase() === email)) return { status: 'error', message: 'Something went wrong. Please call 855-IRISH-LIFE.' }
  const amount = cents(str(fd, 'amount'))
  const mailedOn = isoDate(str(fd, 'mailedOn'))
  const today = isoToday()
  if (amount < 100) return { status: 'error', message: 'Please enter the amount of the check.' }
  if (amount > balance(e) + 100) return { status: 'error', message: `That's more than the balance of ${money(balance(e))}. Please check the amount.` }
  if (!mailedOn || mailedOn > today || mailedOn < String(Number(today.slice(0, 4)) - 1) + today.slice(4)) return { status: 'error', message: 'Please enter the date you mailed it.' }
  const notice = { id: newId(), amount, mailedOn, checkNumber: str(fd, 'checkNumber').slice(0, 30) || undefined, note: str(fd, 'note').slice(0, 300) || undefined, reportedAt: new Date().toISOString(), reportedBy: email }
  await update((d) => { const x = d.enrollments.find((y) => y.id === id); if (x) (x.checkNotices ??= []).push(notice) })
  const who = `${e.student.firstName} ${e.student.lastName}`
  await audit(email, 'reported a check in the mail', who, `${money(amount)} mailed ${mailedOn}${notice.checkNumber ? `, check #${notice.checkNumber}` : ''}`)
  if (!testMode()) {
    const to = (process.env.CONTACT_TO || 'info@irishlifeexperience.com').split(',')[0].trim()
    try {
      await sendEmail({ to, subject: `Check on the way: ${money(amount)} for ${who}`, text: [
        `${email} says they mailed a check for ${who}.`, '', `Amount: ${money(amount)}`, `Mailed on: ${mailedOn}`,
        ...(notice.checkNumber ? [`Check number: ${notice.checkNumber}`] : []), ...(notice.note ? [`Note: ${notice.note}`] : []), '',
        `Record it when it arrives: ${await origin()}/staff/students/${id}/#checks`,
      ].join('\n') })
    } catch (err) { console.error('[portal] check notice email failed', (err as Error).message) }
  }
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  return { status: 'done', message: `We'll watch for your check for ${money(amount)} and mark it paid when it arrives. Reminders for this payment are paused while it's on its way.` }
}

/** Staff: they've looked at a failed payment, refund or dispute. */
export async function resolvePaymentAlert(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const alertId = str(fd, 'alertId')
  await update((d) => {
    const a = d.enrollments.find((x) => x.id === id)?.paymentAlerts?.find((x) => x.id === alertId)
    if (a && !a.resolvedAt) { a.resolvedAt = new Date().toISOString(); a.resolvedBy = by }
  })
  await audit(by, 'marked a payment alert handled', id)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/`)
}

/** Staff: the check arrived. Records it as a payment and closes the notice. */
export async function receiveCheck(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const noticeId = str(fd, 'noticeId')
  const got = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    const n = e?.checkNotices?.find((c) => c.id === noticeId)
    if (!e || !n || n.receivedAt) return null
    const amount = cents(str(fd, 'amount')) || n.amount
    const date = isoDate(str(fd, 'date')) || isoToday()
    const pid = newId()
    e.payments.push({ id: pid, date, amount, method: 'check', note: n.checkNumber ? `Check #${n.checkNumber}` : 'Check (mailed by family)' })
    n.receivedAt = date
    n.paymentId = pid
    return { e, amount, check: n.checkNumber, from: n.reportedBy }
  })
  if (got) {
    await audit(staff, 'recorded mailed check', `${got.e.student.firstName} ${got.e.student.lastName}`)
    await sendPaymentNotice(got.e, { amount: got.amount, how: got.check ? `Check #${got.check} (mailed)` : 'Check (mailed)', paidBy: payerName(got.e, got.from), recordedBy: staff })
  }
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/#checks`)
}

/** Staff: remove a check notice that won't arrive (e.g. the family paid another way). */
export async function dismissCheck(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const noticeId = str(fd, 'noticeId')
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e?.checkNotices) return ''
    e.checkNotices = e.checkNotices.filter((c) => c.id !== noticeId)
    return `${e.student.firstName} ${e.student.lastName}`
  })
  if (name) await audit(staff, 'removed check notice', name)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/#checks`)
}

// ── Staff admin ──

function parseGuardians(fd: FormData) {
  return [1, 2]
    .map((n) => ({ name: str(fd, `g${n}Name`), email: normEmail(str(fd, `g${n}Email`)), phone: str(fd, `g${n}Phone`) || undefined, relation: str(fd, `g${n}Relation`) || undefined }))
    .filter((g) => g.email || g.name)
}

const PROFILE_KEYS: (keyof Profile)[] = ['program', 'irish', 'middleName', 'sex', 'grade', 'shirt', 'school', 'street', 'city', 'state', 'zip', 'homePhone', 'studentPhone', 'livesWith', 'canBike', 'inboundConnecting', 'outboundConnecting', 'extension', 'funFact']

function parseProfile(fd: FormData): Profile {
  const p: Profile = {}
  for (const k of PROFILE_KEYS) { const v = str(fd, `p_${k}`); if (v) p[k] = v }
  const b = isoDate(str(fd, 'p_birthdate'))
  if (b) p.birthdate = b
  return p
}

export async function createEnrollment(fd: FormData) {
  const staff = await requireStaff()
  const data = await read()
  const tripId = data.trips[0].id
  const price = cents(str(fd, 'price') || '6550')
  const id = await update((d) => {
    const id = newId()
    d.enrollments.push({
      id,
      tripId,
      student: { firstName: str(fd, 'firstName'), lastName: str(fd, 'lastName'), email: normEmail(str(fd, 'studentEmail')) || undefined },
      guardians: parseGuardians(fd),
      profile: parseProfile(fd),
      price,
      schedule: defaultSchedule(price),
      payments: [],
      checklist: DEFAULT_CHECKLIST.map((c) => ({ ...c, done: c.key === 'application', doneAt: c.key === 'application' ? new Date().toISOString().slice(0, 10) : undefined })),
      status: str(fd, 'status') === 'accepted' ? 'accepted' : 'applicant',
      createdAt: new Date().toISOString(),
    })
    if (str(fd, 'status') === 'accepted') depositDueOnAcceptance(d.enrollments[d.enrollments.length - 1])
    return id
  })
  await audit(staff, 'added student', `${str(fd, 'firstName')} ${str(fd, 'lastName')}`, `${str(fd, 'status') === 'accepted' ? 'accepted' : 'applicant'}, price ${money(price)}`)
  const welcome = str(fd, 'status') === 'accepted' && fd.get('sendWelcome') === 'on' ? `?welcome=${await deliverWelcome(id, staff)}` : ''
  redirect(`/staff/students/${id}/${welcome}`)
}

// ── Acceptance & welcome email ──

const WELCOME_LINK_MINUTES = 3 * 24 * 60

/** Emails each guardian (and the student, without payment details) their welcome pack with their own sign-in link. */
async function deliverWelcome(id: string, staff: string): Promise<'sent' | 'test' | 'error' | 'none'> {
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e || !isActive(e)) return 'none'
  const trip = data.trips.find((t) => t.id === e.tripId) ?? data.trips[0]
  const to: WelcomeFor[] = [
    ...e.guardians.filter((g) => g.email).map((g) => ({ name: g.name, email: g.email, isStudent: false })),
    ...(e.student.email ? [{ name: e.student.firstName, email: e.student.email, isStudent: true }] : []),
  ]
  if (!to.length) return 'none'

  // We don't attach the blank forms: families download them from their own
  // dashboard (Forms and Documents). Keeps the e-mail light and out of spam.
  const attached: string[] = []

  let result: 'sent' | 'test' | 'error' = testMode() ? 'test' : 'sent'
  if (!testMode()) {
    const base = await origin()
    for (const r of to) {
      const link = `${base}/portal/verify/?t=${await createLoginToken('family', r.email, WELCOME_LINK_MINUTES)}`
      const msg = buildWelcome(e, trip, r, link, { stripe: stripeEnabled(), attached })
      try {
        await sendEmail({ to: r.email, ...msg })
      } catch (err) {
        console.error('[portal] welcome email failed', (err as Error).message)
        result = 'error'
      }
    }
  }
  if (result !== 'error') {
    await update((d) => { const x = d.enrollments.find((y) => y.id === id); if (x) { x.welcomeSentAt = new Date().toISOString(); tick(x, 'acceptance') } })
  }
  await audit(staff, result === 'error' ? 'welcome e-mail failed' : 'sent welcome e-mail', `${e.student.firstName} ${e.student.lastName}`, to.map((r) => r.email).join(', '))
  return result
}

export async function sendWelcomeEmail(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const result = await deliverWelcome(id, staff)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/?welcome=${result}`)
}

/** Accepted ↔ withdrawn. Withdrawn families can't sign in; nothing is deleted. */
export async function setStatus(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const status = str(fd, 'status') === 'withdrawn' ? 'withdrawn' : 'accepted'
  const wasApplicant = (await read()).enrollments.find((x) => x.id === id)?.status === 'applicant'
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return ''
    if (status === 'accepted' && e.status === 'applicant') depositDueOnAcceptance(e)
    e.status = status
    e.statusChangedAt = new Date().toISOString()
    return `${e.student.firstName} ${e.student.lastName}`
  })
  if (name) await audit(staff, status === 'withdrawn' ? 'marked withdrawn' : wasApplicant ? 'accepted applicant' : 'restored to accepted', name)
  const welcome = status === 'accepted' && fd.get('sendWelcome') === 'on' ? `&welcome=${await deliverWelcome(id, staff)}` : ''
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/?status=${wasApplicant && status === 'accepted' ? 'accepted-new' : status}${welcome}`)
}

/** Mail-in forms: staff tick off the signed original when it arrives at the office. */
export async function setOriginalReceived(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const formId = str(fd, 'formId')
  const received = str(fd, 'received') === '1'
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return ''
    e.originals ??= {}
    if (received) e.originals[formId] = isoDate(str(fd, 'date')) || new Date().toISOString().slice(0, 10)
    else delete e.originals[formId]
    syncContracts(e, d.trips.find((t) => t.id === e.tripId) ?? d.trips[0])
    return `${e.student.firstName} ${e.student.lastName}`
  })
  if (name) await audit(staff, received ? 'marked original received' : 'unmarked original', name, formId)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/#documents`)
}

export async function saveEnrollment(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const result = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return null
    // Which parts changed, by name (never their contents, except money), for the access log.
    const changed: string[] = []
    const note = (label: string, before: unknown, after: unknown) => { if (JSON.stringify(before) !== JSON.stringify(after)) changed.push(label) }
    const oldPrice = e.price
    const ticks = e.checklist.filter((c) => c.done).length
    const was = { student: e.student, guardians: e.guardians, profile: e.profile, notes: e.staffNotes, connecting: e.connectingFrom, roommate: e.roommateNotes, schedule: e.schedule }
    e.student = { firstName: str(fd, 'firstName'), lastName: str(fd, 'lastName'), email: normEmail(str(fd, 'studentEmail')) || undefined }
    e.guardians = parseGuardians(fd)
    e.profile = parseProfile(fd)
    e.staffNotes = str(fd, 'staffNotes') || undefined
    // Price changes go through the Price & adjustments card (setBasePrice), which also refits the schedule.
    if (fd.has('price')) e.price = cents(str(fd, 'price'))
    e.connectingFrom = str(fd, 'connectingFrom') || undefined
    e.roommateNotes = str(fd, 'roommateNotes') || undefined
    e.schedule = e.schedule.map((s, i) => ({
      label: str(fd, `s${i}Label`) || s.label,
      amount: cents(str(fd, `s${i}Amount`)),
      due: isoDate(str(fd, `s${i}Due`)) || s.due,
    }))
    e.checklist = e.checklist.map((c) => {
      const done = fd.get(`c_${c.key}`) === 'on'
      return { ...c, done, doneAt: done ? c.doneAt ?? new Date().toISOString().slice(0, 10) : undefined }
    })
    note('student name or e-mail', was.student, e.student)
    note('parents or guardians', was.guardians, e.guardians)
    note('profile', was.profile, e.profile)
    note('staff notes', was.notes, e.staffNotes)
    note('connecting flight', was.connecting, e.connectingFrom)
    note('roommate notes', was.roommate, e.roommateNotes)
    note('payment schedule', was.schedule, e.schedule)
    if (oldPrice !== e.price) changed.push(`price ${money(oldPrice)} → ${money(e.price)}`)
    const nowTicks = e.checklist.filter((c) => c.done).length
    if (nowTicks !== ticks) changed.push(`checklist ${ticks} → ${nowTicks} done`)
    return { who: `${e.student.firstName} ${e.student.lastName}`, changed }
  })
  if (result) await audit(by, 'edited student record', result.who, result.changed.join('; ') || 'no changes')
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/?saved=1`)
}

export async function addPayment(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const amount = cents(str(fd, 'amount'))
  if (amount > 0) {
    const method = (str(fd, 'method') || 'check') as PaymentMethod
    const who = await update((d) => {
      const e = d.enrollments.find((x) => x.id === id)
      e?.payments.push({
        id: newId(),
        date: isoDate(str(fd, 'date')) || new Date().toISOString().slice(0, 10),
        amount,
        method,
        note: str(fd, 'note') || undefined,
      })
      return e
    })
    if (who) {
      await audit(by, 'recorded payment', `${who.student.firstName} ${who.student.lastName}`, `${money(amount)} by ${method}`)
      if (method !== 'scholarship') {
        const how = { check: 'Check', card: 'Card', transfer: 'Bank transfer', other: 'Other' }[method as string] ?? method
        await sendPaymentNotice(who, { amount, how: `${how}${str(fd, 'note') ? ` (${str(fd, 'note')})` : ''}, entered by Staff`, paidBy: who.guardians.map((g) => g.name).filter(Boolean).join(' / ') || 'The family', recordedBy: by })
      }
    }
  }
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/`)
}

// ── Price & adjustments ──

const back = (id: string, msg: string): never => {
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/?price=${msg}#price`)
}

/** The program price before any scholarship, discount or charge. The last installment is refitted. */
export async function setBasePrice(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const raw = str(fd, 'basePrice')
  const amount = cents(raw)
  if (!raw || amount <= 0 || amount > 5_000_000) back(id, 'bad')
  const r = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return null
    const before = basePriceOf(e)
    e.basePrice = amount
    applyAdjustments(e)
    return { who: `${e.student.firstName} ${e.student.lastName}`, before, price: e.price }
  })
  if (r) await audit(by, 'changed program price', r.who, `${money(r.before)} → ${money(amount)}; now owes ${money(r.price)}`)
  back(id, 'saved')
}

export async function addAdjustment(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const kind = str(fd, 'kind') as keyof typeof ADJUST_KINDS
  const amount = cents(str(fd, 'amount'))
  if (!(kind in ADJUST_KINDS) || amount <= 0 || amount > 5_000_000) back(id, 'bad')
  const label = str(fd, 'label').slice(0, 120) || ADJUST_KINDS[kind]
  const r = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return null
    e.basePrice = basePriceOf(e)
    ;(e.adjustments ??= []).push({ id: newId(), kind, label, amount, at: new Date().toISOString(), by })
    applyAdjustments(e)
    return { who: `${e.student.firstName} ${e.student.lastName}`, price: e.price }
  })
  if (r) await audit(by, 'added price adjustment', r.who, `${ADJUST_KINDS[kind]} ${kind === 'charge' ? '+' : '−'}${money(amount)} (${label}); now owes ${money(r.price)}`)
  back(id, 'saved')
}

export async function removeAdjustment(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const aid = str(fd, 'adjustmentId')
  const r = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    const a = e?.adjustments?.find((x) => x.id === aid)
    if (!e || !a) return null
    e.adjustments = e.adjustments!.filter((x) => x.id !== aid)
    applyAdjustments(e)
    return { who: `${e.student.firstName} ${e.student.lastName}`, a, price: e.price }
  })
  if (r) await audit(by, 'removed price adjustment', r.who, `${r.a.label} ${money(r.a.amount)}; now owes ${money(r.price)}`)
  back(id, 'saved')
}

/** Corrects a payment staff entered (amount, date, method, note). Online and donation payments are fixed at their source. */
export async function editPayment(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const pid = str(fd, 'paymentId')
  const amount = cents(str(fd, 'amount'))
  const method = str(fd, 'method') as PaymentMethod
  if (amount <= 0 || !['check', 'card', 'transfer', 'scholarship', 'other'].includes(method)) back(id, 'bad')
  const r = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    const p = e?.payments.find((x) => x.id === pid)
    if (!e || !p || p.stripeSessionId || p.donationId) return null
    const before = `${money(p.amount)} ${p.method} ${p.date}`
    p.amount = amount
    p.method = method
    p.date = isoDate(str(fd, 'date')) || p.date
    p.note = str(fd, 'note') || undefined
    return { who: `${e.student.firstName} ${e.student.lastName}`, before, after: `${money(p.amount)} ${p.method} ${p.date}` }
  })
  if (r) await audit(by, 'edited payment', r.who, `${r.before} → ${r.after}`)
  back(id, r ? 'payment' : 'bad')
}

export async function deletePayment(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const pid = str(fd, 'paymentId')
  const gone = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    const p = e?.payments.find((x) => x.id === pid)
    if (e) e.payments = e.payments.filter((x) => x.id !== pid)
    return e && p ? { who: `${e.student.firstName} ${e.student.lastName}`, p } : null
  })
  if (gone) await audit(by, 'deleted payment', gone.who, `${money(gone.p.amount)} by ${gone.p.method} on ${gone.p.date}${gone.p.stripeSessionId ? ' (online payment)' : ''}`)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/`)
}

export async function deleteEnrollment(fd: FormData) {
  const by = await requireOwner()
  const id = str(fd, 'id')
  // The Applications list deletes from its own rows and returns there.
  const fromApplications = str(fd, 'back') === 'applications'
  if (str(fd, 'confirm') !== 'DELETE') {
    redirect(fromApplications ? '/staff/applications/?err=' + encodeURIComponent('Type DELETE in capitals to remove an application.') : `/staff/students/${id}/`)
  }
  const e = (await read()).enrollments.find((x) => x.id === id)
  await update((d) => { d.enrollments = d.enrollments.filter((x) => x.id !== id) })
  await removeAllUploads(id)
  const who = e ? `${e.student.firstName} ${e.student.lastName}` : id
  await audit(by, 'permanently deleted student', who)
  redirect(fromApplications ? '/staff/applications/?deleted=' + encodeURIComponent(who) : '/staff/')
}

/** Itinerary lines: "YYYY-MM-DD | Base | Title | Details". Contacts: "Name | Role | Phone | Email". Dates: "YYYY-MM-DD | Label". */
export async function saveTrip(fd: FormData) {
  const by = await requireStaff()
  const lines = (k: string) => str(fd, k).split('\n').map((l) => l.trim()).filter(Boolean)
  const cells = (l: string) => l.split('|').map((c) => c.trim())
  await update((d) => {
    const t = d.trips[0]
    t.name = str(fd, 'name') || t.name
    t.departs = isoDate(str(fd, 'departs')) || t.departs
    t.returns = isoDate(str(fd, 'returns')) || t.returns
    t.outboundFlight = str(fd, 'outboundFlight')
    t.returnFlight = str(fd, 'returnFlight')
    t.announcements = str(fd, 'announcements')
    t.mailingAddress = str(fd, 'mailingAddress') || undefined
    const days = str(fd, 'reminderDays').split(/[,\s]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 60)
    t.reminders = { enabled: fd.get('remindersEnabled') === 'on', daysBefore: days.length ? [...new Set(days)].sort((a, b) => b - a) : [10, 7, 3] }
    t.itinerary = lines('itinerary').map(cells).map(([date, base, title, ...rest]) => ({
      date: isoDate(date ?? '') || t.departs, base: base ?? '', title: title ?? '', details: rest.join(' | ') || undefined,
    }))
    t.packing = lines('packing')
    t.contacts = lines('contacts').map(cells).map(([name, role, phone, email]) => ({ name: name ?? '', role: role ?? '', phone: phone || undefined, email: email || undefined }))
    t.importantDates = lines('importantDates').map(cells).map(([date, ...label]) => ({ date: isoDate(date ?? '') || t.departs, label: label.join(' | ') }))
    t.souvenirs = lines('souvenirs').map((l) => l.startsWith('#')
      ? { group: l.replace(/^#+\s*/, '') }
      : (([name, price]) => ({ name: name ?? '', price: price || undefined }))(cells(l)))
  })
  await audit(by, 'edited trip settings')
  revalidatePath('/portal', 'layout')
  redirect('/staff/trip/?saved=1')
}

// ── Documents & medical ──

export async function saveMedical(fd: FormData) {
  const email = await requireFamily()
  const id = str(fd, 'id')
  const yesNo = (k: string) => (['Yes', 'No'].includes(str(fd, k)) ? str(fd, k) : '')
  const result = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    // It's signed by a parent and grants consent to treatment, so a student's own login can't submit it.
    if (!e || !isFamilyOf(email, e) || !isGuardian(e, email)) return 'refused'
    const history = Object.fromEntries(HISTORY.map((h, i) => [h, yesNo(`h${i}`)]))
    const signed = str(fd, 'studentSignature') && str(fd, 'parentSignature') && Object.values(history).every(Boolean) &&
      yesNo('overseasCover') && yesNo('counselingPast') && yesNo('counselingNow') && isoDate(str(fd, 'tetanus')) && fd.get('consentTreatment') === 'on'
    // The page requires all of these, so this only happens if something went around it.
    if (!signed || !str(fd, 'e1Name') || !str(fd, 'e1Phone')) return 'incomplete'
    const now = new Date().toISOString()
    const counseling = yesNo('counselingPast') === 'Yes' || yesNo('counselingNow') === 'Yes'
    const c = (k: string) => (counseling ? str(fd, k) : '')
    e.medical = {
      allergies: str(fd, 'allergies'),
      medications: str(fd, 'medications'),
      conditions: str(fd, 'conditions'),
      dietary: str(fd, 'dietary'),
      otherNotes: str(fd, 'otherNotes'),
      doctorName: str(fd, 'doctorName'),
      doctorPhone: str(fd, 'doctorPhone'),
      insuranceProvider: str(fd, 'insuranceProvider'),
      insurancePolicy: str(fd, 'insurancePolicy'),
      emergency: [1, 2].map((n) => ({ name: str(fd, `e${n}Name`), relation: str(fd, `e${n}Relation`), phone: str(fd, `e${n}Phone`) })).filter((x) => x.name || x.phone),
      // Passport details moved to their own form; keep anything entered here before that.
      passportName: e.medical?.passportName ?? '',
      passportExpiry: e.medical?.passportExpiry ?? '',
      consentTreatment: true,
      full: {
        insurancePhone: str(fd, 'insurancePhone'),
        overseasCover: yesNo('overseasCover'),
        bloodType: str(fd, 'bloodType'),
        height: str(fd, 'height'),
        weight: str(fd, 'weight'),
        immunizationsCurrent: yesNo('immunizationsCurrent'),
        canSwim: str(fd, 'canSwim'),
        canBike: str(fd, 'canBike'),
        history,
        tetanus: isoDate(str(fd, 'tetanus')),
        counselingPast: yesNo('counselingPast'),
        counselingNow: yesNo('counselingNow'),
        counselingReason: c('counselingReason'),
        counselingHowLong: c('counselingHowLong'),
        counselorRelease: counseling ? yesNo('counselorRelease') : '',
        counselorName: c('counselorName'),
        counselorClinic: c('counselorClinic'),
        counselorPhone: c('counselorPhone'),
        studentSignature: str(fd, 'studentSignature'),
        parentSignature: str(fd, 'parentSignature'),
        signedAt: now,
        signedBy: email,
      },
      updatedAt: now,
      updatedBy: email,
    }
    if (medicalComplete(e)) tick(e, 'medical')
    return 'saved'
  })
  await audit(email, result === 'saved' ? 'signed medical form' : `medical form ${result}`, id)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(result === 'refused' ? '/portal/' : `/portal/medical/?s=${id}&${result === 'saved' ? 'saved' : 'incomplete'}=1`)
}

export type OnlineFormState = { status: 'idle' | 'error'; message?: string }

/** A family submits one of the online forms: release, flights, passport or school credit (see online.ts). */
export async function saveOnlineForm(_prev: OnlineFormState, fd: FormData): Promise<OnlineFormState> {
  const email = await requireFamily()
  const id = str(fd, 'id')
  const form = onlineForm(str(fd, 'form'))
  if (!form) return { status: 'error', message: 'Something went wrong. Please reload the page and try again.' }
  const result = await update<{ who?: string; error?: string }>((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e || !isFamilyOf(email, e)) return { error: 'We couldn’t find that enrollment. Please sign in again.' }
    if (form.guardianOnly && !isGuardian(e, email)) return { error: 'A parent or guardian needs to sign in with their own e-mail to submit this form.' }
    // A signed release stays as signed. Staff can reopen it if it has to be signed again.
    if (form.id === 'release' && e.online?.release) return { error: 'This release has already been signed.' }
    const trip = d.trips.find((t) => t.id === e.tripId) ?? d.trips[0]
    const { answers, problem } = validateOnline(sectionsFor(form.id, trip), (k) => str(fd, k))
    if (problem) return { error: `Please check “${problem}.”` }

    e.online = { ...e.online, [form.id]: {
      submittedAt: new Date().toISOString(),
      submittedBy: email,
      answers,
      ...(form.id === 'release' && { terms: releaseBlocks(trip.departs.slice(0, 4)) }),
    } }
    // Signing the release online completes it: no original to mail in.
    if (form.id === 'release') tick(e, 'agreement')
    if (form.id === 'flight') {
      e.profile = { ...e.profile, inboundConnecting: answers.inConnecting, outboundConnecting: answers.outConnecting, extension: answers.extending }
      e.connectingFrom = answers.inConnecting === 'Yes'
        ? `${answers.inCity} → Boston, ${answers.inAirline} ${answers.inFlight}, lands ${clock(answers.inArrives)}`
        : undefined
      tick(e, 'flight')
    }
    return { who: `${e.student.firstName} ${e.student.lastName}` }
  })
  if (result.error) {
    await audit(email, `${form.title} not accepted`, id)
    return { status: 'error', message: result.error }
  }
  await audit(email, form.id === 'release' ? 'signed participant and parent release' : `submitted ${form.title.toLowerCase()}`, result.who)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/portal/forms/${form.id}/?s=${id}&saved=1`)
}

/** Staff clear a signed release so the family can sign it again (wrong name, changed terms…). */
export async function reopenRelease(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  const who = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e?.online?.release) return null
    delete e.online.release
    const c = e.checklist.find((x) => x.key === 'agreement')
    if (c) { c.done = false; c.doneAt = undefined }
    return `${e.student.firstName} ${e.student.lastName}`
  })
  if (who) await audit(by, 'reopened signed release for signing again', who)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/?saved=1`)
}

async function removeUploadFor(by: string, id: string, uploadId: string, may: (e: Parameters<typeof isFamilyOf>[1]) => boolean) {
  const result = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return null
    const who = `${e.student.firstName} ${e.student.lastName}`
    if (!may(e)) return { who, removed: undefined, refused: true }
    const upload = (e.uploads ?? []).find((u) => u.id === uploadId)
    e.uploads = (e.uploads ?? []).filter((u) => u.id !== uploadId)
    return { who, removed: upload, refused: false }
  })
  if (result?.removed) {
    await removeUpload(id, uploadId)
    await audit(by, 'deleted document', result.who, `${result.removed.kind}: ${result.removed.fileName}`)
  } else if (result?.refused) {
    await audit(by, 'document delete refused', result.who, uploadId)
  }
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
}

export async function deleteUpload(fd: FormData) {
  const email = await requireFamily()
  const id = str(fd, 'id')
  await removeUploadFor(email, id, str(fd, 'uploadId'), (e) => isFamilyOf(email, e))
  redirect(`/portal/documents/?s=${id}`)
}

export async function staffDeleteUpload(fd: FormData) {
  const by = await requireStaff()
  const id = str(fd, 'id')
  await removeUploadFor(by, id, str(fd, 'uploadId'), () => true)
  redirect(`/staff/students/${id}/`)
}

export async function deleteForm(fd: FormData) {
  const by = await requireStaff()
  const formId = str(fd, 'formId')
  const title = (await read()).trips.flatMap((t) => t.forms).find((f) => f.id === formId)?.title
  await update((d) => {
    for (const t of d.trips) {
      t.forms = t.forms.filter((f) => f.id !== formId)
      if (formId.startsWith('builtin-')) t.hiddenForms = [...(t.hiddenForms ?? []), formId]
    }
  })
  if (!formId.startsWith('builtin-')) await removeForm(formId)
  await audit(by, 'deleted blank form', title ?? formId)
  revalidatePath('/portal', 'layout')
  redirect('/staff/trip/#forms')
}

// ── Scheduled emails ──

const AUDIENCE_VALUES: CampaignAudience[] = ['all', 'missing_docs', 'missing_forms', 'missing_medical', 'missing_passport', 'balance_owing', 'paid_in_full']

export async function saveCampaign(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const kind = str(fd, 'triggerType')
  const days = Math.max(0, Math.min(400, Math.round(Number(str(fd, 'days')) || 0)))
  const trigger: CampaignTrigger = kind === 'date' ? { type: 'date', date: isoDate(str(fd, 'date')) || isoToday() }
    : kind === 'afterReturn' ? { type: 'afterReturn', days }
    : kind === 'afterAcceptance' ? { type: 'afterAcceptance', days }
    : { type: 'beforeDeparture', days }
  const audience = (AUDIENCE_VALUES as string[]).includes(str(fd, 'audience')) ? (str(fd, 'audience') as CampaignAudience) : 'all'
  const now = new Date().toISOString()
  const fields = {
    name: str(fd, 'name') || 'Untitled e-mail', enabled: fd.get('enabled') === 'on', trigger, audience,
    includeStudents: fd.get('includeStudents') === 'on', subject: str(fd, 'subject') || 'A note from the ILE Team', body: String(fd.get('body') ?? '').trim(), updatedAt: now,
  }
  const saved = await update((d) => {
    d.campaigns ??= []
    const c = d.campaigns.find((x) => x.id === id)
    if (c) { Object.assign(c, fields); return c.id }
    const n: Campaign = { id: newId(), ...fields, sent: {}, createdAt: now }
    d.campaigns.push(n)
    return n.id
  })
  await audit(staff, id ? 'edited scheduled e-mail' : 'created scheduled e-mail', undefined, fields.name)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/emails/${saved}/?saved=1`)
}

export async function toggleCampaign(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const name = await update((d) => { const c = d.campaigns?.find((x) => x.id === id); if (!c) return ''; c.enabled = !c.enabled; return `${c.name}: ${c.enabled ? 'on' : 'off'}` })
  if (name) await audit(staff, 'switched scheduled e-mail', undefined, name)
  revalidatePath('/staff', 'layout')
  redirect(str(fd, 'back') || '/staff/emails/')
}

export async function deleteCampaign(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  await update((d) => { d.campaigns = (d.campaigns ?? []).filter((x) => x.id !== id) })
  await audit(staff, 'deleted scheduled e-mail')
  revalidatePath('/staff', 'layout')
  redirect('/staff/emails/')
}

export async function addStarterCampaigns() {
  const staff = await requireStaff()
  await update((d) => { d.campaigns ??= []; d.campaigns.push(...starterCampaigns()) })
  await audit(staff, 'added starter scheduled e-mails')
  revalidatePath('/staff', 'layout')
  redirect('/staff/emails/?starters=1')
}

export async function campaignSendNow(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const r = await sendCampaignNow(id, await origin(), staff)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/emails/${id}/?sentNow=${r.sent}&failed=${r.failed}`)
}

export async function campaignSendTest(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const r = await sendCampaignTest(id, staff, await origin())
  redirect(`/staff/emails/${id}/?test=${r}`)
}

export async function runScheduledNow() {
  const staff = await requireStaff()
  const r = await runCampaigns(await origin(), staff)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/emails/?ran=${r.sent}&failed=${r.failed}`)
}

// ── Website applications ──

export async function approveApplication(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return ''
    if (e.status !== 'accepted') depositDueOnAcceptance(e)
    e.status = 'accepted'
    e.statusChangedAt = new Date().toISOString()
    e.review = { decision: 'approved', at: new Date().toISOString(), by: staff }
    return `${e.student.firstName} ${e.student.lastName}`
  })
  if (name) await audit(staff, 'approved application', name)
  const welcome = name && fd.get('sendWelcome') === 'on' ? await deliverWelcome(id, staff) : 'skipped'
  revalidatePath('/staff', 'layout')
  revalidatePath('/portal', 'layout')
  redirect(`/staff/applications/${id}/?approved=1&welcome=${welcome}`)
}

export async function declineApplication(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  if (!e) redirect('/staff/applications/')
  await update((d) => {
    const x = d.enrollments.find((y) => y.id === id)
    if (!x) return
    x.status = 'declined'
    x.statusChangedAt = new Date().toISOString()
    x.review = { decision: 'declined', at: new Date().toISOString(), by: staff }
  })
  await audit(staff, 'did not accept application', `${e.student.firstName} ${e.student.lastName}`)
  let emailed = 'no'
  if (fd.get('sendEmail') === 'on' && !testMode()) {
    const to = [...e.guardians.map((g) => g.email), e.student.email].filter(Boolean) as string[]
    const text = [
      `Dear ${e.guardians[0]?.name.split(' ')[0] || e.student.firstName},`, '',
      `Thank you for ${e.student.firstName}'s application to the Irish Life Experience and for the time you put into it. We received many strong applications this year and, after careful review, we aren't able to offer ${e.student.firstName} a place in this year's program.`, '',
      "We'd be glad to hear from you again in a future year. If you have any questions, just reply to this email or call 855-IRISH-LIFE.", '',
      'With warm wishes,', 'The ILE Team',
    ].join('\n')
    for (const addr of to) {
      try { await sendEmail({ to: addr, subject: `Your Irish Life Experience application for ${e.student.firstName}`, text }); emailed = 'yes' }
      catch (err) { console.error('[portal] decline email failed', (err as Error).message); emailed = 'error' }
    }
  } else if (fd.get('sendEmail') === 'on') emailed = 'test'
  revalidatePath('/staff', 'layout')
  redirect(`/staff/applications/${id}/?declined=1&emailed=${emailed}`)
}

/** Undo a decision: back to a pending applicant (access off again if they'd been approved). */
export async function reopenApplication(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return ''
    e.status = 'applicant'
    e.review = undefined
    return `${e.student.firstName} ${e.student.lastName}`
  })
  if (name) await audit(staff, 'reopened application', name)
  revalidatePath('/staff', 'layout')
  revalidatePath('/portal', 'layout')
  redirect(`/staff/applications/${id}/`)
}

export type EditApplicationState = { status: 'idle' | 'error'; message?: string; invalid?: string[] }

/** Staff corrections to what the family typed (a wrong email, birthdate…). The student record follows. */
export async function saveApplicationEdits(_prev: EditApplicationState, fd: FormData): Promise<EditApplicationState> {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const raw = Object.fromEntries(FIELDS.map((f) => [f.name, f.type === 'checkbox' ? fd.getAll(f.name).map(String) : String(fd.get(f.name) ?? '')]))
  const result = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e?.application) return null
    const v = validateEdit(e.application.answers, raw)
    if (v.ok && v.changed.length) editApplication(e, v.answers, staff)
    return { v, who: `${e.student.firstName} ${e.student.lastName}` }
  })
  if (!result) return { status: 'error', message: 'This application is no longer here. It may have been deleted.' }
  const { v, who } = result
  if (!v.ok) return { status: 'error', message: `Nothing was saved yet. Please check: ${v.invalid.map((f) => f.label).join(', ')}.`, invalid: v.invalid.map((f) => f.name) }
  // Which answers changed, by name (never their contents), for the access log.
  if (v.changed.length) await audit(staff, 'edited application', who, v.changed.map((f) => f.label).join('; '))
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/applications/${id}/?edited=${v.changed.length}`)
}

export type AddApplicationState = { status: 'idle' | 'error'; message?: string; invalid?: string[] }

/**
 * Staff enter an application that arrived by e-mail or on paper. It is saved to the
 * dashboard as an applicant, exactly like a website submission, but nothing is e-mailed
 * and nothing is sent to HubSpot. Same validation as the public form, so the record is complete.
 */
export async function addApplication(_prev: AddApplicationState, fd: FormData): Promise<AddApplicationState> {
  const staff = await requireStaff()
  const raw = Object.fromEntries(FIELDS.map((f) => [f.name, f.type === 'checkbox' ? fd.getAll(f.name).map(String) : String(fd.get(f.name) ?? '')]))
  const v = validate(raw)
  if (!v.ok) return { status: 'error', message: `Nothing was saved yet. Please check: ${v.invalid.map((n) => FIELDS.find((f) => f.name === n)?.label ?? n).join(', ')}.`, invalid: v.invalid }
  const id = await saveApplication(v.answers)
  await audit(staff, 'added application by hand', `${v.answers.firstName} ${v.answers.lastName}`)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/applications/${id}/?added=1`)
}

// ── Payment reminders ──

export async function setRemindersPaused(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const paused = str(fd, 'paused') === '1'
  const name = await update((d) => { const e = d.enrollments.find((x) => x.id === id); if (!e) return ''; e.remindersPaused = paused || undefined; return `${e.student.firstName} ${e.student.lastName}` })
  if (name) await audit(staff, paused ? 'paused payment reminders' : 'resumed payment reminders', name)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/#reminders`)
}

export async function remindNow(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const data = await read()
  const e = data.enrollments.find((x) => x.id === id)
  const result = e ? await sendReminderNow(e, data.trips.find((t) => t.id === e.tripId) ?? data.trips[0], await origin(), staff) : 'none'
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/?reminder=${result}#reminders`)
}

export async function runRemindersNow() {
  const staff = await requireStaff()
  const r = await runReminders(await origin(), staff)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/reminders/?ran=${r.sent}&failed=${r.failed}${r.disabled ? '&off=1' : ''}`)
}

// ── Donations & scholarships ──

/** Adds or edits a donation. Applying it to a student records a matching scholarship payment on their account. */
export async function saveDonation(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id') || newId()
  const amount = cents(str(fd, 'amount'))
  const enrollmentId = str(fd, 'enrollmentId') || undefined
  await update((d) => {
    d.donations ??= []
    const old = d.donations.find((x) => x.id === id)
    // Undo the previous scholarship payment, then record the current one.
    if (old?.paymentId) {
      const e = d.enrollments.find((x) => x.id === old.enrollmentId)
      if (e) e.payments = e.payments.filter((p) => p.id !== old.paymentId)
    }
    const don: Donation = {
      id,
      date: isoDate(str(fd, 'date')) || old?.date || new Date().toISOString().slice(0, 10),
      firstName: str(fd, 'firstName') || undefined,
      lastName: str(fd, 'lastName') || undefined,
      organization: str(fd, 'organization') || undefined,
      address: str(fd, 'address') || undefined,
      email: normEmail(str(fd, 'email')) || undefined,
      phone: str(fd, 'phone') || undefined,
      amount,
      note: str(fd, 'note') || undefined,
      enrollmentId,
    }
    const e = enrollmentId ? d.enrollments.find((x) => x.id === enrollmentId) : undefined
    if (e && amount > 0) {
      don.paymentId = newId()
      const from = don.organization || [don.firstName, don.lastName].filter(Boolean).join(' ') || 'donor'
      e.payments.push({ id: don.paymentId, date: don.date!, amount, method: 'scholarship', note: `Scholarship from ${from}`, donationId: id })
    } else don.enrollmentId = undefined
    if (old) Object.assign(old, don, { paymentId: don.paymentId })
    else d.donations.push(don)
  })
  await audit(staff, str(fd, 'id') ? 'edited donation' : 'added donation', undefined, `${(amount / 100).toFixed(2)}`)
  revalidatePath('/staff', 'layout')
  revalidatePath('/portal', 'layout')
  redirect('/staff/donations/?saved=1')
}

export async function deleteDonation(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  await update((d) => {
    const old = d.donations?.find((x) => x.id === id)
    if (!old) return
    if (old.paymentId) {
      const e = d.enrollments.find((x) => x.id === old.enrollmentId)
      if (e) e.payments = e.payments.filter((p) => p.id !== old.paymentId)
    }
    d.donations = d.donations!.filter((x) => x.id !== id)
  })
  await audit(staff, 'removed donation')
  revalidatePath('/staff', 'layout')
  revalidatePath('/portal', 'layout')
  redirect('/staff/donations/')
}

// ── Spreadsheet import (upload is in app/staff/import/upload/route.ts) ──

export async function confirmImport(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const counts = await update((d) => {
    const p = d.pendingImport
    if (!p || p.id !== id) return null
    const tripId = d.trips[0].id
    for (const e of p.enrollments) d.enrollments.push({ ...e, tripId })
    d.donations ??= []
    d.donations.push(...p.donations)
    d.pendingImport = undefined
    return { students: p.enrollments.length, donations: p.donations.length, file: p.fileName }
  })
  if (counts) await audit(staff, 'imported spreadsheet', undefined, `${counts.file}: ${counts.students} students, ${counts.donations} donations`)
  revalidatePath('/staff', 'layout')
  redirect(counts ? `/staff/import/?done=${counts.students}&dons=${counts.donations}` : '/staff/import/')
}

export async function cancelImport() {
  const by = await requireStaff()
  await update((d) => { d.pendingImport = undefined })
  await audit(by, 'canceled spreadsheet import')
  redirect('/staff/import/')
}

// ── Test site only ──

export async function loadSampleFamilies() {
  const by = await requireStaff()
  if (!testMode()) redirect('/staff/')
  await update((d) => { d.enrollments.push(...sampleEnrollments(d.trips[0].id)) })
  await audit(by, 'loaded sample families (test site)')
  revalidatePath('/staff', 'layout')
  redirect('/staff/?sample=1')
}

export async function clearAllStudents(fd: FormData) {
  const by = await requireStaff()
  if (!testMode() || str(fd, 'confirm') !== 'CLEAR') redirect('/staff/')
  const ids = (await read()).enrollments.map((e) => e.id)
  await audit(by, 'cleared all students (test site)', undefined, `${ids.length} students`)
  await update((d) => { d.enrollments = [] })
  for (const id of ids) await removeAllUploads(id)
  revalidatePath('/staff', 'layout')
  redirect('/staff/')
}

/** Owner: send the "payment received" email for a made-up payment, to check it arrives. Records nothing. */
export async function sendTestPaymentEmail() {
  const by = await requireOwner()
  if (await rateHit(`test-payment-email:${by}`, 5, HOUR)) redirect('/staff/payments/?err=' + encodeURIComponent('That’s a lot of test e-mails. Try again in an hour.'))
  const results = await sendTestPaymentNotice(by)
  await audit(by, 'sent test payment e-mail', undefined, results.map((r) => `${r.to}${r.ok ? '' : ' (failed)'}`).join(', '))
  const failed = results.filter((r) => !r.ok).map((r) => r.to)
  redirect('/staff/payments/?' + (failed.length
    ? 'err=' + encodeURIComponent(`Couldn’t send to ${failed.join(', ')}.`)
    : 'sent=' + encodeURIComponent(results.map((r) => r.to).join(', '))))
}
