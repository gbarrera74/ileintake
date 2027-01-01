import 'server-only'
import { createHmac, timingSafeEqual } from 'crypto'
import type { Destination, Enrollment, GraduateMarks, Passport, Season } from './types'

// Adventure Passport (Stage 1) logic: the default season-one catalog, the rotating
// on-site QR codes, the per-student access gate, and small progress helpers. The
// records themselves live in the portal's encrypted store (see store.ts and types.ts).

// ── The on-site QR code ──
//
// At each stop a chaperone's phone shows a QR code that a student scans. The code is
// not a secret stored anywhere: it is a short HMAC over the season, the destination
// and a one-minute time window, signed with PORTAL_SECRET. Because it rotates every
// minute and is tied to the stop, a screenshot passed around later stops working, and
// a code from one destination can't award another. The scan path proves the student
// was on-site; staff can also award the same stamp by hand when there is no signal
// (the dependable fallback).

const WINDOW_MS = 60_000
/** How many past windows a code still verifies for, covering clock skew and the moment between showing and scanning. */
const GRACE_WINDOWS = 1

function secret() {
  const s = process.env.PORTAL_SECRET
  if (s) return s
  if (process.env.NODE_ENV === 'production') throw new Error('PORTAL_SECRET is not set')
  return 'dev-only-portal-secret'
}

const windowNow = (at = Date.now()) => Math.floor(at / WINDOW_MS)

function sign(seasonId: string, destId: string, window: number) {
  return createHmac('sha256', secret()).update(`stamp|${seasonId}|${destId}|${window}`).digest('base64url').slice(0, 24)
}

/** The code to show right now for this destination, and when it stops being valid. */
export function currentStampToken(seasonId: string, destId: string, at = Date.now()) {
  const window = windowNow(at)
  return { token: sign(seasonId, destId, window), validUntil: (window + 1 + GRACE_WINDOWS) * WINDOW_MS }
}

/** True if `token` is a live code for this destination (the current window, or one of the recent grace windows). */
export function verifyStampToken(seasonId: string, destId: string, token: string, at = Date.now()): boolean {
  if (!token || token.length > 64) return false
  const now = windowNow(at)
  const got = Buffer.from(token)
  for (let w = now; w >= now - GRACE_WINDOWS; w--) {
    const want = Buffer.from(sign(seasonId, destId, w))
    if (want.length === got.length && timingSafeEqual(want, got)) return true
  }
  return false
}

// ── The per-student access gate ──

/** Has a staff member unlocked this student's passport (on arrival in Ireland)? Families can't open it until then. */
export const passportUnlocked = (e: Enrollment): boolean => Boolean(e.passport?.unlockedAt)

/** Returns this student's passport, creating an empty locked one bound to `seasonId` if they don't have one yet. */
export function ensurePassport(e: Enrollment, seasonId: string): Passport {
  if (!e.passport) {
    e.passport = { seasonId, stamps: [], graduate: { marks: { conduct: false, engagement: false, attendance: false }, awarded: false } }
  } else if (!e.passport.seasonId) {
    e.passport.seasonId = seasonId
  }
  return e.passport
}

// ── The ILE Graduate stamp ──

/** The Graduate stamp can only be awarded once all three marks are checked. */
export const graduateEligible = (marks: GraduateMarks): boolean => marks.conduct && marks.engagement && marks.attendance
export const graduateAwarded = (e: Enrollment): boolean => Boolean(e.passport?.graduate.awarded)

// ── Progress helpers ──

export const earnedStampIds = (e: Enrollment): Set<string> => new Set((e.passport?.stamps ?? []).map((s) => s.destinationId))
export const hasStamp = (e: Enrollment, destId: string): boolean => (e.passport?.stamps ?? []).some((s) => s.destinationId === destId)

/** The season's destinations, in passport order, dropping any that have been deleted from the catalog. */
export function seasonDestinations(season: Season | undefined, catalog: Destination[]): Destination[] {
  if (!season) return []
  const byId = new Map(catalog.map((d) => [d.id, d]))
  return season.destinationIds.map((id) => byId.get(id)).filter((d): d is Destination => Boolean(d))
}

/** The season for a student's trip (Stage 1 runs one season per trip). */
export const seasonForTrip = (seasons: Season[] | undefined, tripId: string): Season | undefined =>
  (seasons ?? []).find((s) => s.tripId === tripId)

/** Count of stamps earned out of the season's total (the finale Graduate stamp is counted separately). */
export function passportProgress(e: Enrollment, dests: Destination[]) {
  const earned = earnedStampIds(e)
  const collectable = dests.filter((d) => d.category !== 'finale')
  const got = collectable.filter((d) => earned.has(d.id)).length
  return { earned: got, total: collectable.length }
}

// ── The default season-one catalog (editable by staff before the season opens) ──

const TONES = ['forest', 'green', 'blue', 'sea', 'plum'] as const

type Seed = { name: string; category: Destination['category']; art: string; blurb?: string }

/** Grounded in the first summer's itinerary. Staff add, edit, reorder, or retire any of these on the back end. */
const SEED_DESTINATIONS: Seed[] = [
  { name: 'Waterford, Home Base', category: 'destination', art: '⚓', blurb: 'Where the journey begins.' },
  { name: 'Rock of Cashel', category: 'destination', art: '🏰' },
  { name: 'Blarney Castle and Stone', category: 'destination', art: '🗿' },
  { name: 'Ross Castle, Killarney', category: 'destination', art: '🏯' },
  { name: 'Ring of Kerry', category: 'destination', art: '🚌' },
  { name: 'Dingle Peninsula', category: 'destination', art: '🐬' },
  { name: 'Cliffs of Moher', category: 'destination', art: '🌊' },
  { name: 'The Burren', category: 'destination', art: '🪨' },
  { name: 'Aran Islands', category: 'destination', art: '⛴️' },
  { name: 'Kylemore Abbey and Connemara', category: 'destination', art: '⛪' },
  { name: 'Dublin City, Book of Kells', category: 'destination', art: '📖' },
  { name: 'Croke Park, Gaelic Games', category: 'destination', art: '🏐' },
  { name: 'Glendalough', category: 'destination', art: '🌲' },
  { name: 'Trad Music Session', category: 'workshop', art: '🎻', blurb: 'Awarded on-site by ILE Staff.' },
  { name: 'Irish Dance and Céilí', category: 'workshop', art: '💃', blurb: 'Awarded on-site by ILE Staff.' },
  { name: 'Irish Language, Cúpla Focal', category: 'class', art: '🗣️', blurb: 'Awarded for attendance.' },
  { name: 'Irish History', category: 'class', art: '📜', blurb: 'Awarded for attendance.' },
  { name: 'ILE Graduate', category: 'finale', art: '🎓', blurb: 'The final stamp, earned at the end of the program.' },
]

/** The seeded destinations, with stable ids and per-category order, for a fresh install. */
export function defaultDestinations(newId: () => string): Destination[] {
  const order: Record<string, number> = {}
  return SEED_DESTINATIONS.map((s) => {
    order[s.category] = (order[s.category] ?? 0) + 1
    return {
      id: newId(),
      name: s.name,
      category: s.category,
      order: order[s.category],
      art: s.art,
      tone: s.category === 'finale' ? 'forest' : TONES[order[s.category]! % TONES.length],
      blurb: s.blurb,
    }
  })
}

/** The default season for a trip, including every seeded destination in catalog order. */
export function defaultSeason(newId: () => string, trip: { id: string; name: string; departs: string }, destinations: Destination[]): Season {
  const now = new Date().toISOString()
  return {
    id: newId(),
    name: `${trip.name} Adventure Passport`,
    year: Number(trip.departs.slice(0, 4)) || new Date().getUTCFullYear(),
    tripId: trip.id,
    destinationIds: destinations.map((d) => d.id),
    createdAt: now,
    updatedAt: now,
  }
}
