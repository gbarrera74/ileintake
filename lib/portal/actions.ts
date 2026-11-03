'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { PORTAL_ORIGIN } from '@/lib/seo/site'
import { testMode } from './testmode'
import { sampleEnrollments } from './sample'
import { update, read, newId, defaultSchedule, DEFAULT_CHECKLIST, isActive, syncContracts, tick, balance, money, isoToday } from './store'
import { normEmail, allowed, isAdmin, createLoginToken, consumeLoginToken, createLoginCode, consumeLoginCode, checkStaffPassword, hashPassword, MIN_PASSWORD, startSession, endSession, requireStaff, requireFamily, isFamilyOf } from './session'
import { removeUpload, removeForm, removeAllUploads, readFormFile } from './files'
import { sendLoginCode, sendStaffPasswordEmail, sendEmail, type Attachment } from './email'
import { buildWelcome, type WelcomeFor } from './welcome'
import { audit } from './audit'
import { runReminders, sendReminderNow } from './reminders'
import { starterCampaigns, sendCampaignNow, sendCampaignTest, runCampaigns } from './campaigns'
import { stripeEnabled } from './stripe'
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

const recent = new Map<string, number[]>()
function throttled(key: string, limit = 5) {
  const now = Date.now()
  const hits = (recent.get(key) ?? []).filter((t) => now - t < 15 * 60_000)
  hits.push(now)
  recent.set(key, hits)
  return hits.length > limit
}
const clientIp = async () => (await headers()).get('cf-connecting-ip') ?? 'local'
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

export type CodeState = { status: 'idle' | 'code' | 'error'; email?: string; message?: string; testCode?: string }

/** Family sign-in, step 1: email a 6-digit code. */
export async function requestCode(_prev: CodeState, fd: FormData): Promise<CodeState> {
  const email = normEmail(str(fd, 'email'))
  if (!validEmail(email)) return { status: 'error', message: 'Please enter a valid email address.' }
  if (throttled(`e:${email}`) || throttled(`i:${await clientIp()}`, 20)) {
    return { status: 'error', email: str(fd, 'resend') ? email : undefined, message: 'Too many requests. Please wait a few minutes and try again.' }
  }

  // Same answer whether or not the email is on file, so the form can't be used to look people up.
  const sent: CodeState = { status: 'code', email, message: `If ${email} is on an accepted ILE enrollment, a 6-digit code is on its way. Check your inbox (and spam folder).` }
  if (!(await allowed('family', email))) return sent

  const code = await createLoginCode(email)
  // Test site only: show the code on screen so testers don't need email set up.
  if (testMode()) return { ...sent, message: 'Test site: no email is sent. Your code is below.', testCode: code }

  try {
    await sendLoginCode(email, code)
  } catch (e) {
    console.error('[portal] sign-in code email failed', (e as Error).message)
    return { status: 'error', message: 'We couldn’t send the email just now. Please try again, or call 855-IRISH-LIFE.' }
  }
  return sent
}

export type LoginState = { status: 'idle' | 'error'; message?: string }

/** Family sign-in, step 2: swap the code for a session. */
export async function verifyCode(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const email = normEmail(str(fd, 'email'))
  const code = str(fd, 'code').replace(/\D/g, '')
  if (throttled(`v:${await clientIp()}`, 30)) return { status: 'error', message: 'Too many tries. Please wait a few minutes and try again.' }
  // The email may have stopped being on an accepted enrollment since the code was sent.
  if (code.length !== 6 || !(await consumeLoginCode(email, code)) || !(await allowed('family', email))) {
    return { status: 'error', message: 'That code is wrong or has expired. Check your most recent email, or request a new code.' }
  }
  await startSession('family', email)
  redirect('/portal/')
}

/** Staff sign-in: email and password. */
export async function staffSignIn(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const email = normEmail(str(fd, 'email'))
  const password = String(fd.get('password') ?? '')
  const ip = await clientIp()
  // Only wrong attempts count (see below), so check without adding one.
  if (tooManyFailures(`pw:${email}`, 5) || tooManyFailures(`pwi:${ip}`, 20)) {
    return { status: 'error', message: 'Too many tries. Please wait 15 minutes, or set a new password below.' }
  }
  if (!password || !(await checkStaffPassword(email, password))) {
    throttled(`pw:${email}`)
    throttled(`pwi:${ip}`)
    return { status: 'error', message: 'That email and password don’t match. First time here, or forgot your password? Set one below.' }
  }
  recent.delete(`pw:${email}`)
  await update((d) => { const a = d.staff?.find((x) => x.email === email); if (a) a.lastSignIn = new Date().toISOString() })
  await startSession('staff', email)
  await audit(email, 'staff sign-in')
  redirect('/staff/')
}

function tooManyFailures(key: string, limit: number) {
  const now = Date.now()
  return (recent.get(key) ?? []).filter((t) => now - t < 15 * 60_000).length >= limit
}

const PASSWORD_LINK_MINUTES = 60
const INVITE_DAYS = 7

const staffPasswordLink = async (email: string, minutes: number) => `${await origin()}/staff/set-password/?t=${await createLoginToken('staff-setup', email, minutes)}`

export type PasswordLinkState = { status: 'idle' | 'sent' | 'error'; message?: string; testLink?: string }

/** First time or forgot: email a link for creating a password. Only staff emails get one. */
export async function requestStaffPasswordLink(_prev: PasswordLinkState, fd: FormData): Promise<PasswordLinkState> {
  const email = normEmail(str(fd, 'email'))
  if (!validEmail(email)) return { status: 'error', message: 'Please enter a valid email address.' }
  if (throttled(`e:${email}`) || throttled(`i:${await clientIp()}`, 20)) return { status: 'error', message: 'Too many requests. Please wait a few minutes and try again.' }
  const sent: PasswordLinkState = { status: 'sent', message: `If ${email} is a staff account, a link to set your password is on its way.` }
  if (!(await allowed('staff', email))) return sent
  const link = await staffPasswordLink(email, PASSWORD_LINK_MINUTES)
  if (testMode()) return { status: 'sent', message: 'Test site: no email is sent. Use the button below.', testLink: link }
  try {
    await sendStaffPasswordEmail(email, link, { invite: false })
  } catch (e) {
    console.error('[portal] staff password email failed', (e as Error).message)
    return { status: 'error', message: 'We couldn’t send the email just now. Please try again.' }
  }
  return sent
}

/** The page behind the emailed link: save the new password and sign in. */
export async function setStaffPassword(_prev: LoginState, fd: FormData): Promise<LoginState> {
  const password = String(fd.get('password') ?? '')
  if (password.length < MIN_PASSWORD) return { status: 'error', message: `Please use at least ${MIN_PASSWORD} characters.` }
  if (password !== String(fd.get('confirm') ?? '')) return { status: 'error', message: 'Those two passwords don’t match.' }
  const email = await consumeLoginToken('staff-setup', str(fd, 't'))
  if (!email || !(await allowed('staff', email))) return { status: 'error', message: 'This link has expired or was already used. Request a new one on the staff login page.' }
  const passwordHash = await hashPassword(password)
  const now = Date.now()
  await update((d) => {
    d.staff ??= []
    let a = d.staff.find((x) => x.email === email)
    if (!a) { a = { email, addedAt: new Date(now).toISOString(), addedBy: 'PORTAL_ADMINS' }; d.staff.push(a) }
    a.passwordHash = passwordHash
    a.passwordChangedAt = now
    a.lastSignIn = new Date(now).toISOString()
  })
  await audit(email, 'set staff password')
  await startSession('staff', email)
  redirect('/staff/')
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
  const by = await requireStaff()
  const email = normEmail(str(fd, 'email'))
  if (!validEmail(email)) teamNote({ err: 'Please enter a valid email address.' })
  if (await allowed('staff', email)) teamNote({ err: `${email} already has a staff login.` })
  await update((d) => { (d.staff ??= []).push({ email, name: str(fd, 'name') || undefined, addedAt: new Date().toISOString(), addedBy: by }) })
  await audit(by, 'added staff login', email)
  teamNote(await inviteStaff(email, by))
}

export async function sendStaffLink(fd: FormData) {
  const by = await requireStaff()
  const email = normEmail(str(fd, 'email'))
  if (!(await allowed('staff', email))) teamNote({ err: 'That person no longer has a staff login.' })
  await audit(by, 'sent staff password link', email)
  teamNote(await inviteStaff(email, by))
}

/** Ends someone's staff access straight away. Owners (PORTAL_ADMINS) can only be changed on the server. */
export async function removeStaff(fd: FormData) {
  const by = await requireStaff()
  const email = normEmail(str(fd, 'email'))
  if (email === by) teamNote({ err: 'You can’t remove your own login.' })
  if (isAdmin(email)) teamNote({ err: `${email} is an owner, set on the server. Ask Edwin to remove it from PORTAL_ADMINS.` })
  await update((d) => {
    d.staff = (d.staff ?? []).filter((a) => a.email !== email)
    d.tokens = d.tokens.filter((t) => !(t.scope === 'staff-setup' && t.email === email))
  })
  await audit(by, 'removed staff login', email)
  teamNote({ done: `Removed ${email}. Their access has ended.` })
}

export async function signOut() {
  await endSession('family')
  redirect('/login/')
}

export async function staffSignOut() {
  await endSession('staff')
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

/** Staff: the check arrived. Records it as a payment and closes the notice. */
export async function receiveCheck(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const noticeId = str(fd, 'noticeId')
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    const n = e?.checkNotices?.find((c) => c.id === noticeId)
    if (!e || !n || n.receivedAt) return ''
    const amount = cents(str(fd, 'amount')) || n.amount
    const date = isoDate(str(fd, 'date')) || isoToday()
    const pid = newId()
    e.payments.push({ id: pid, date, amount, method: 'check', note: n.checkNumber ? `Check #${n.checkNumber}` : 'Check (mailed by family)' })
    n.receivedAt = date
    n.paymentId = pid
    return `${e.student.firstName} ${e.student.lastName}`
  })
  if (name) await audit(staff, 'recorded mailed check', name)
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
    return id
  })
  const welcome = str(fd, 'status') === 'accepted' && fd.get('sendWelcome') === 'on' ? `?welcome=${await deliverWelcome(id, staff)}` : ''
  redirect(`/staff/students/${id}/${welcome}`)
}

// ── Acceptance & welcome email ──

const WELCOME_LINK_MINUTES = 7 * 24 * 60
const MAX_ATTACH = 15 * 1024 * 1024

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

  const attachments: Attachment[] = []
  let total = 0
  for (const f of trip.forms) {
    try {
      const content = await readFormFile(f)
      if (total + content.length > MAX_ATTACH) continue // too big to attach; it's on the dashboard
      attachments.push({ filename: f.fileName, type: f.mime, content })
      total += content.length
    } catch { /* missing file: families can still download it from the dashboard */ }
  }
  const attached = trip.forms.filter((f) => attachments.some((a) => a.filename === f.fileName)).map((f) => f.title)

  let result: 'sent' | 'test' | 'error' = testMode() ? 'test' : 'sent'
  if (!testMode()) {
    const base = await origin()
    for (const r of to) {
      const link = `${base}/portal/verify/?t=${await createLoginToken('family', r.email, WELCOME_LINK_MINUTES)}`
      const msg = buildWelcome(e, trip, r, link, { stripe: stripeEnabled(), attached })
      try {
        await sendEmail({ to: r.email, ...msg, attachments: r.isStudent ? undefined : attachments })
      } catch (err) {
        console.error('[portal] welcome email failed', (err as Error).message)
        result = 'error'
      }
    }
  }
  if (result !== 'error') {
    await update((d) => { const x = d.enrollments.find((y) => y.id === id); if (x) { x.welcomeSentAt = new Date().toISOString(); tick(x, 'acceptance') } })
  }
  await audit(staff, result === 'error' ? 'welcome email failed' : 'sent welcome email', `${e.student.firstName} ${e.student.lastName}`, to.map((r) => r.email).join(', '))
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
  await requireStaff()
  const id = str(fd, 'id')
  await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return
    e.student = { firstName: str(fd, 'firstName'), lastName: str(fd, 'lastName'), email: normEmail(str(fd, 'studentEmail')) || undefined }
    e.guardians = parseGuardians(fd)
    e.profile = parseProfile(fd)
    e.staffNotes = str(fd, 'staffNotes') || undefined
    e.price = cents(str(fd, 'price'))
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
  })
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/?saved=1`)
}

export async function addPayment(fd: FormData) {
  await requireStaff()
  const id = str(fd, 'id')
  const amount = cents(str(fd, 'amount'))
  if (amount > 0) {
    await update((d) => {
      d.enrollments.find((x) => x.id === id)?.payments.push({
        id: newId(),
        date: isoDate(str(fd, 'date')) || new Date().toISOString().slice(0, 10),
        amount,
        method: (str(fd, 'method') || 'check') as PaymentMethod,
        note: str(fd, 'note') || undefined,
      })
    })
  }
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/`)
}

export async function deletePayment(fd: FormData) {
  await requireStaff()
  const id = str(fd, 'id')
  const pid = str(fd, 'paymentId')
  await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (e) e.payments = e.payments.filter((p) => p.id !== pid)
  })
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
  redirect(`/staff/students/${id}/`)
}

export async function deleteEnrollment(fd: FormData) {
  await requireStaff()
  const id = str(fd, 'id')
  if (str(fd, 'confirm') !== 'DELETE') redirect(`/staff/students/${id}/`)
  await update((d) => { d.enrollments = d.enrollments.filter((x) => x.id !== id) })
  await removeAllUploads(id)
  redirect('/staff/')
}

/** Itinerary lines: "YYYY-MM-DD | Base | Title | Details". Contacts: "Name | Role | Phone | Email". Dates: "YYYY-MM-DD | Label". */
export async function saveTrip(fd: FormData) {
  await requireStaff()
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
  })
  revalidatePath('/portal', 'layout')
  redirect('/staff/trip/?saved=1')
}

// ── Documents & medical ──

export async function saveMedical(fd: FormData) {
  const email = await requireFamily()
  const id = str(fd, 'id')
  const ok = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e || !isFamilyOf(email, e)) return false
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
      passportName: str(fd, 'passportName'),
      passportExpiry: isoDate(str(fd, 'passportExpiry')),
      consentTreatment: fd.get('consentTreatment') === 'on',
      updatedAt: new Date().toISOString(),
      updatedBy: email,
    }
    const c = e.checklist.find((x) => x.key === 'medical')
    if (c && !c.done && e.medical.consentTreatment && e.medical.emergency.length) { c.done = true; c.doneAt = new Date().toISOString().slice(0, 10) }
    return true
  })
  revalidatePath('/portal', 'layout')
  redirect(ok ? `/portal/medical/?s=${id}&saved=1` : '/portal/')
}

async function removeUploadFor(id: string, uploadId: string, may: (e: Parameters<typeof isFamilyOf>[1]) => boolean) {
  const removed = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e || !may(e)) return false
    const before = e.uploads?.length ?? 0
    e.uploads = (e.uploads ?? []).filter((u) => u.id !== uploadId)
    return e.uploads.length < before
  })
  if (removed) await removeUpload(id, uploadId)
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
}

export async function deleteUpload(fd: FormData) {
  const email = await requireFamily()
  const id = str(fd, 'id')
  await removeUploadFor(id, str(fd, 'uploadId'), (e) => isFamilyOf(email, e))
  redirect(`/portal/documents/?s=${id}`)
}

export async function staffDeleteUpload(fd: FormData) {
  await requireStaff()
  const id = str(fd, 'id')
  await removeUploadFor(id, str(fd, 'uploadId'), () => true)
  redirect(`/staff/students/${id}/`)
}

export async function deleteForm(fd: FormData) {
  await requireStaff()
  const formId = str(fd, 'formId')
  await update((d) => {
    for (const t of d.trips) {
      t.forms = t.forms.filter((f) => f.id !== formId)
      if (formId.startsWith('builtin-')) t.hiddenForms = [...(t.hiddenForms ?? []), formId]
    }
  })
  if (!formId.startsWith('builtin-')) await removeForm(formId)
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
    name: str(fd, 'name') || 'Untitled email', enabled: fd.get('enabled') === 'on', trigger, audience,
    includeStudents: fd.get('includeStudents') === 'on', subject: str(fd, 'subject') || 'A note from the ILE team', body: String(fd.get('body') ?? '').trim(), updatedAt: now,
  }
  const saved = await update((d) => {
    d.campaigns ??= []
    const c = d.campaigns.find((x) => x.id === id)
    if (c) { Object.assign(c, fields); return c.id }
    const n: Campaign = { id: newId(), ...fields, sent: {}, createdAt: now }
    d.campaigns.push(n)
    return n.id
  })
  await audit(staff, id ? 'edited scheduled email' : 'created scheduled email', undefined, fields.name)
  revalidatePath('/staff', 'layout')
  redirect(`/staff/emails/${saved}/?saved=1`)
}

export async function toggleCampaign(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const name = await update((d) => { const c = d.campaigns?.find((x) => x.id === id); if (!c) return ''; c.enabled = !c.enabled; return `${c.name}: ${c.enabled ? 'on' : 'off'}` })
  if (name) await audit(staff, 'switched scheduled email', undefined, name)
  revalidatePath('/staff', 'layout')
  redirect(str(fd, 'back') || '/staff/emails/')
}

export async function deleteCampaign(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  await update((d) => { d.campaigns = (d.campaigns ?? []).filter((x) => x.id !== id) })
  await audit(staff, 'deleted scheduled email')
  revalidatePath('/staff', 'layout')
  redirect('/staff/emails/')
}

export async function addStarterCampaigns() {
  const staff = await requireStaff()
  await update((d) => { d.campaigns ??= []; d.campaigns.push(...starterCampaigns()) })
  await audit(staff, 'added starter scheduled emails')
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
  await requireStaff()
  await update((d) => { d.pendingImport = undefined })
  redirect('/staff/import/')
}

// ── Test site only ──

export async function loadSampleFamilies() {
  await requireStaff()
  if (!testMode()) redirect('/staff/')
  await update((d) => { d.enrollments.push(...sampleEnrollments(d.trips[0].id)) })
  revalidatePath('/staff', 'layout')
  redirect('/staff/?sample=1')
}

export async function clearAllStudents(fd: FormData) {
  await requireStaff()
  if (!testMode() || str(fd, 'confirm') !== 'CLEAR') redirect('/staff/')
  const ids = (await read()).enrollments.map((e) => e.id)
  await update((d) => { d.enrollments = [] })
  for (const id of ids) await removeAllUploads(id)
  revalidatePath('/staff', 'layout')
  redirect('/staff/')
}
