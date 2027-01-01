'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { update, read, newId, isActive } from './store'
import { requireStaff, requireFamily, isFamilyOf } from './session'
import { audit } from './audit'
import {
  ensurePassport, verifyStampToken, graduateEligible, passportUnlocked, seasonForTrip,
} from './passport'
import type { Destination, Enrollment, GraduateMarks, StampCategory } from './types'

// Server actions for the Adventure Passport. Staff actions require a staff session and are
// never gated. Family actions (claiming a scanned stamp) require a family session AND that the
// student's passport has been unlocked by staff: a locked passport can't be opened or stamped.

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const who = (e: Enrollment) => `${e.student.firstName} ${e.student.lastName}`

function revalidate() {
  revalidatePath('/portal', 'layout')
  revalidatePath('/staff', 'layout')
}

const CATEGORIES: StampCategory[] = ['destination', 'workshop', 'class', 'finale']
const TONES = ['forest', 'green', 'blue', 'sea', 'plum']

// ── Student: claim a scanned stamp ──

/** The student taps "Add This Stamp" on the page their camera opened from the chaperone's QR code. */
export async function claimStamp(fd: FormData) {
  const email = await requireFamily()
  const destId = str(fd, 'd')
  const token = str(fd, 't')
  const wantId = str(fd, 's')
  const data = await read()

  // Only this person's own, unlocked passports can be stamped.
  const mine = data.enrollments.filter((e) => isFamilyOf(email, e) && passportUnlocked(e))
  const e = (wantId && mine.find((x) => x.id === wantId)) || (mine.length === 1 ? mine[0] : undefined)
  if (!e) redirect('/portal/passport/?scan=choose')

  const season = seasonForTrip(data.seasons, e.tripId)
  const dest = data.destinations?.find((d) => d.id === destId)
  if (!season || !dest || dest.retired) redirect(`/portal/passport/?s=${e.id}&scan=invalid`)
  if (!verifyStampToken(season.id, dest.id, token)) redirect(`/portal/passport/?s=${e.id}&scan=expired`)

  const added = await update((d) => {
    const x = d.enrollments.find((y) => y.id === e.id)
    if (!x || !passportUnlocked(x)) return false
    const p = ensurePassport(x, season.id)
    if (p.stamps.some((s) => s.destinationId === dest.id)) return false // already have it: idempotent
    p.stamps.push({ destinationId: dest.id, at: new Date().toISOString(), how: 'scan' })
    return true
  })
  if (added) await audit(email, 'passport stamp collected by scan', who(e), dest.name)
  revalidate()
  redirect(`/portal/passport/?s=${e.id}&new=${added ? dest.id : ''}`)
}

// ── Staff: the per-student release switch ──

/** Open a student's passport to their family. Done on arrival in Ireland, per student. */
export async function unlockPassport(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return ''
    const season = seasonForTrip(d.seasons, e.tripId)
    const p = ensurePassport(e, season?.id ?? '')
    p.unlockedAt = new Date().toISOString()
    p.unlockedBy = staff
    return who(e)
  })
  if (name) await audit(staff, 'unlocked passport', name)
  revalidate()
  redirect(str(fd, 'back') || `/staff/passport/student/${id}/`)
}

/** Close a student's passport again (e.g. unlocked by mistake). Their stamps are kept. */
export async function lockPassport(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e?.passport) return ''
    e.passport.unlockedAt = undefined
    e.passport.unlockedBy = undefined
    return who(e)
  })
  if (name) await audit(staff, 'locked passport', name)
  revalidate()
  redirect(str(fd, 'back') || `/staff/passport/student/${id}/`)
}

// ── Staff: award a stamp by hand ──

function giveStamp(e: Enrollment, seasonId: string, destId: string, staff: string): boolean {
  const p = ensurePassport(e, seasonId)
  if (p.stamps.some((s) => s.destinationId === destId)) return false
  p.stamps.push({ destinationId: destId, at: new Date().toISOString(), how: 'staff', by: staff })
  return true
}

/** Award one stamp to one student. */
export async function awardStamp(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const destId = str(fd, 'destId')
  const result = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    const dest = d.destinations?.find((x) => x.id === destId)
    if (!e || !dest) return null
    const season = seasonForTrip(d.seasons, e.tripId)
    const added = giveStamp(e, season?.id ?? '', destId, staff)
    return { name: who(e), dest: dest.name, added }
  })
  if (result?.added) await audit(staff, 'awarded passport stamp by hand', result.name, result.dest)
  revalidate()
  redirect(str(fd, 'back') || `/staff/passport/student/${id}/`)
}

/** Take a stamp back (awarded by mistake). */
export async function removeStamp(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const destId = str(fd, 'destId')
  const result = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    const dest = d.destinations?.find((x) => x.id === destId)
    if (!e?.passport || !dest) return null
    const before = e.passport.stamps.length
    e.passport.stamps = e.passport.stamps.filter((s) => s.destinationId !== destId)
    return e.passport.stamps.length !== before ? { name: who(e), dest: dest.name } : null
  })
  if (result) await audit(staff, 'removed passport stamp', result.name, result.dest)
  revalidate()
  redirect(str(fd, 'back') || `/staff/passport/student/${id}/`)
}

/** Award one stamp to a whole group: every accepted student on the trip, or a chosen subset. */
export async function awardStampGroup(fd: FormData) {
  const staff = await requireStaff()
  const destId = str(fd, 'destId')
  const mode = str(fd, 'mode') // 'all' or 'pick'
  const picked = new Set(fd.getAll('ids').map((x) => String(x)))
  const result = await update((d) => {
    const dest = d.destinations?.find((x) => x.id === destId)
    if (!dest) return null
    const season = d.seasons?.find((s) => s.destinationIds.includes(destId)) ?? seasonForTrip(d.seasons, d.trips[0]?.id)
    if (!season) return null
    let count = 0
    for (const e of d.enrollments) {
      if (e.tripId !== season.tripId || !isActive(e)) continue
      if (mode === 'pick' && !picked.has(e.id)) continue
      if (giveStamp(e, season.id, destId, staff)) count++
    }
    return { dest: dest.name, count }
  })
  if (result?.count) await audit(staff, 'awarded passport stamp to a group', result.dest, `${result.count} student(s)`)
  revalidate()
  redirect(`/staff/passport/award/?done=${result?.count ?? 0}`)
}

// ── Staff: the ILE Graduate stamp ──

/** Tick or untick one of the three marks. Unticking a mark holds back an already-awarded Graduate stamp. */
export async function setGraduateMark(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const mark = str(fd, 'mark') as keyof GraduateMarks
  const on = str(fd, 'on') === '1'
  if (mark !== 'conduct' && mark !== 'engagement' && mark !== 'attendance') redirect(`/staff/passport/student/${id}/`)
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return ''
    const season = seasonForTrip(d.seasons, e.tripId)
    const p = ensurePassport(e, season?.id ?? '')
    p.graduate.marks[mark] = on
    if (!on && p.graduate.awarded) { p.graduate.awarded = false; p.graduate.awardedAt = undefined; p.graduate.awardedBy = undefined }
    return who(e)
  })
  if (name) await audit(staff, `marked Graduate ${mark} ${on ? 'met' : 'not met'}`, name)
  revalidate()
  redirect(str(fd, 'back') || `/staff/passport/student/${id}/`)
}

/** Award the ILE Graduate stamp. Only possible once all three marks are checked. */
export async function awardGraduate(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const result = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e) return null
    const season = seasonForTrip(d.seasons, e.tripId)
    const p = ensurePassport(e, season?.id ?? '')
    if (!graduateEligible(p.graduate.marks) || p.graduate.awarded) return null
    p.graduate.awarded = true
    p.graduate.awardedAt = new Date().toISOString()
    p.graduate.awardedBy = staff
    return who(e)
  })
  if (result) await audit(staff, 'awarded the ILE Graduate stamp', result)
  revalidate()
  redirect(str(fd, 'back') || `/staff/passport/student/${id}/`)
}

/** Take the Graduate stamp back. */
export async function revokeGraduate(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'id')
  const name = await update((d) => {
    const e = d.enrollments.find((x) => x.id === id)
    if (!e?.passport?.graduate.awarded) return ''
    e.passport.graduate.awarded = false
    e.passport.graduate.awardedAt = undefined
    e.passport.graduate.awardedBy = undefined
    return who(e)
  })
  if (name) await audit(staff, 'revoked the ILE Graduate stamp', name)
  revalidate()
  redirect(str(fd, 'back') || `/staff/passport/student/${id}/`)
}

// ── Staff: the season and the stamp catalog ──

/** Save a season's name and year. */
export async function saveSeason(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'seasonId')
  await update((d) => {
    const s = d.seasons?.find((x) => x.id === id)
    if (!s) return
    s.name = str(fd, 'name') || s.name
    s.year = Number(str(fd, 'year')) || s.year
    s.updatedAt = new Date().toISOString()
  })
  await audit(staff, 'edited passport season')
  revalidate()
  redirect('/staff/passport/season/?saved=1')
}

/** Add a new destination or activity to the catalog, and include it in the given season. */
export async function addDestination(fd: FormData) {
  const staff = await requireStaff()
  const name = str(fd, 'name')
  const category = (CATEGORIES.includes(str(fd, 'category') as StampCategory) ? str(fd, 'category') : 'destination') as StampCategory
  const seasonId = str(fd, 'seasonId')
  if (!name) redirect('/staff/passport/season/?err=name')
  await update((d) => {
    d.destinations ??= []
    const order = Math.max(0, ...d.destinations.filter((x) => x.category === category).map((x) => x.order)) + 1
    const dest: Destination = {
      id: newId(), name, category, order,
      art: str(fd, 'art') || '•',
      tone: TONES.includes(str(fd, 'tone')) ? str(fd, 'tone') : 'green',
      blurb: str(fd, 'blurb') || undefined,
    }
    d.destinations.push(dest)
    const season = d.seasons?.find((s) => s.id === seasonId)
    if (season && category !== 'finale') season.destinationIds.push(dest.id)
  })
  await audit(staff, 'added passport stamp', name)
  revalidate()
  redirect('/staff/passport/season/?added=1')
}

/** Edit a destination's name, art, color or description. */
export async function saveDestination(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'destId')
  const name = await update((d) => {
    const dest = d.destinations?.find((x) => x.id === id)
    if (!dest) return ''
    dest.name = str(fd, 'name') || dest.name
    if (str(fd, 'art')) dest.art = str(fd, 'art')
    if (TONES.includes(str(fd, 'tone'))) dest.tone = str(fd, 'tone')
    dest.blurb = str(fd, 'blurb') || undefined
    return dest.name
  })
  if (name) await audit(staff, 'edited passport stamp', name)
  revalidate()
  redirect('/staff/passport/season/?saved=1')
}

/** Retire a destination (keep it for students who earned it, drop it from the season) or bring it back. */
export async function retireDestination(fd: FormData) {
  const staff = await requireStaff()
  const id = str(fd, 'destId')
  const retire = str(fd, 'retire') === '1'
  const name = await update((d) => {
    const dest = d.destinations?.find((x) => x.id === id)
    if (!dest) return ''
    dest.retired = retire
    if (retire) for (const s of d.seasons ?? []) s.destinationIds = s.destinationIds.filter((x) => x !== id)
    return dest.name
  })
  if (name) await audit(staff, retire ? 'retired passport stamp' : 'restored passport stamp', name)
  revalidate()
  redirect('/staff/passport/season/?saved=1')
}

/** Add or remove a destination from a season's passport. */
export async function toggleSeasonDestination(fd: FormData) {
  const staff = await requireStaff()
  const seasonId = str(fd, 'seasonId')
  const destId = str(fd, 'destId')
  const include = str(fd, 'include') === '1'
  await update((d) => {
    const s = d.seasons?.find((x) => x.id === seasonId)
    if (!s) return
    s.destinationIds = s.destinationIds.filter((x) => x !== destId)
    if (include) s.destinationIds.push(destId)
    s.updatedAt = new Date().toISOString()
  })
  await audit(staff, 'changed a season\u2019s stamps')
  revalidate()
  redirect('/staff/passport/season/?saved=1')
}

/** Move a destination up or down in the season's passport order. */
export async function reorderSeasonDestination(fd: FormData) {
  const staff = await requireStaff()
  const seasonId = str(fd, 'seasonId')
  const destId = str(fd, 'destId')
  const dir = str(fd, 'dir') === 'up' ? -1 : 1
  await update((d) => {
    const s = d.seasons?.find((x) => x.id === seasonId)
    if (!s) return
    const i = s.destinationIds.indexOf(destId)
    const j = i + dir
    if (i < 0 || j < 0 || j >= s.destinationIds.length) return
    ;[s.destinationIds[i], s.destinationIds[j]] = [s.destinationIds[j], s.destinationIds[i]]
    s.updatedAt = new Date().toISOString()
  })
  revalidate()
  redirect('/staff/passport/season/')
}
