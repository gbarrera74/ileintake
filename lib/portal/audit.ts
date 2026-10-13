import 'server-only'
import { appendFile, mkdir, readFile } from 'fs/promises'
import { join } from 'path'
import { DIR } from './store'

// Who looked at what: every document download, staff view of a student's
// record and data export is appended here (no medical or document contents,
// just who / what / when). Staff can review it at /portal/admin/activity/.

const LOG = join(DIR, 'access-log.jsonl')

export type AuditEntry = { ts: string; email: string; action: string; target?: string; detail?: string }

export async function audit(email: string, action: string, target?: string, detail?: string) {
  try {
    await mkdir(DIR, { recursive: true })
    await appendFile(LOG, JSON.stringify({ ts: new Date().toISOString(), email, action, target, detail }) + '\n', { mode: 0o600 })
  } catch (e) {
    console.error('[portal] audit write failed', (e as Error).message)
  }
}

export async function recentAudit(limit = 300): Promise<AuditEntry[]> {
  try {
    const lines = (await readFile(LOG, 'utf8')).trim().split('\n').filter(Boolean)
    return lines.slice(-limit).reverse().map((l) => JSON.parse(l) as AuditEntry)
  } catch {
    return []
  }
}
