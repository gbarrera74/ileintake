import 'server-only'
import { readFile, rename } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import { DIR } from './dir'
import { rows, exec } from './db'
import { encrypt, decrypt } from './crypto'
import { rateHit, HOUR } from './ratelimit'

// Who looked at what: every document download, staff view of a student's record,
// data export and destructive change is recorded here (no medical or document
// contents, just who / what / when). Staff can review it at /staff/activity/.
// Entries are encrypted in the database and kept for PORTAL_AUDIT_DAYS (default two years).

export type AuditEntry = { ts: string; email: string; action: string; target?: string; detail?: string }

const RETENTION_MS = (Number(process.env.PORTAL_AUDIT_DAYS) || 730) * 86_400_000

const insert = (entry: AuditEntry) =>
  exec('INSERT INTO audit_log (ts, data) VALUES (?, ?)', [Date.parse(entry.ts) || Date.now(), encrypt(Buffer.from(JSON.stringify(entry), 'utf8'))])

export async function audit(email: string, action: string, target?: string, detail?: string) {
  try {
    await insert({ ts: new Date().toISOString(), email, action, target, detail })
    if (Math.random() < 0.01) await exec('DELETE FROM audit_log WHERE ts < ?', [Date.now() - RETENTION_MS])
  } catch (e) {
    console.error('[portal] audit write failed', (e as Error).message)
  }
}

/** Logs an event at most once per window for this key, so a flood of blocked requests can't fill the log. */
export async function auditOnce(key: string, email: string, action: string, target?: string, detail?: string, windowMs = HOUR) {
  try {
    if (await rateHit(`audit:${key}`, 1, windowMs)) return
  } catch { /* if the counter fails, log anyway */ }
  await audit(email, action, target, detail)
}

export async function recentAudit(limit = 300): Promise<AuditEntry[]> {
  try {
    const found = await rows<{ data: Buffer }>('SELECT data FROM audit_log ORDER BY ts DESC, id DESC LIMIT ?', [limit])
    return found.map((r) => JSON.parse(decrypt(r.data).toString('utf8')) as AuditEntry)
  } catch (e) {
    console.error('[portal] audit read failed', (e as Error).message)
    return []
  }
}

/** One-time: brings in the old access-log.jsonl from before the log moved to the database. */
export async function importLegacyAudit() {
  const file = join(DIR, 'access-log.jsonl')
  if (!existsSync(file)) return
  for (const line of (await readFile(file, 'utf8')).split('\n').filter(Boolean)) {
    try { await insert(JSON.parse(line) as AuditEntry) } catch { /* skip a damaged line */ }
  }
  await rename(file, `${file}.imported`).catch(() => undefined)
}
