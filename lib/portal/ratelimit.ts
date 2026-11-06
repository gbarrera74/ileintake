import 'server-only'
import { rows, exec } from './db'

// Sign-in throttling kept in the database, so it survives restarts and deploys and
// is shared by every app process. Fixed windows: a key's counter starts at its first
// hit and resets once the window has passed.

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE

/** Counts one hit against `key`. Returns true once the key has gone over `limit` within the window. */
export async function rateHit(key: string, limit: number, windowMs = 15 * MINUTE): Promise<boolean> {
  const now = Date.now()
  // The assignments run left to right: `hits` is decided before `window_start` moves.
  await exec(
    `INSERT INTO rate_limits (k, hits, window_start) VALUES (?, 1, ?)
     ON DUPLICATE KEY UPDATE hits = IF(window_start <= ?, 1, hits + 1), window_start = IF(window_start <= ?, ?, window_start)`,
    [key.slice(0, 190), now, now - windowMs, now - windowMs, now],
  )
  if (Math.random() < 0.02) await exec('DELETE FROM rate_limits WHERE window_start < ?', [now - 2 * HOUR - windowMs]).catch(() => undefined)
  return (await rateCount(key, windowMs)) > limit
}

/** How many hits `key` has in its current window. */
export async function rateCount(key: string, windowMs = 15 * MINUTE): Promise<number> {
  const r = await rows<{ hits: number }>('SELECT hits FROM rate_limits WHERE k = ? AND window_start > ?', [key.slice(0, 190), Date.now() - windowMs])
  return r[0]?.hits ?? 0
}

/** Is `key` already at or over `limit`? Doesn't count a hit. */
export async function rateBlocked(key: string, limit: number, windowMs = 15 * MINUTE): Promise<boolean> {
  return (await rateCount(key, windowMs)) >= limit
}

export const rateClear = (key: string) => exec('DELETE FROM rate_limits WHERE k = ?', [key.slice(0, 190)])
