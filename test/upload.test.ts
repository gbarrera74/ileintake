import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { configure, emptyDatabase } from './_setup'

configure()

let files: typeof import('../lib/portal/files')
let audit: typeof import('../lib/portal/audit')
let db: typeof import('../lib/portal/db')

before(async () => {
  await emptyDatabase()
  delete process.env.PORTAL_CLAMD
  files = await import('../lib/portal/files')
  audit = await import('../lib/portal/audit')
  db = await import('../lib/portal/db')
})
after(async () => { await db.pool().end() })

const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'
const pdf = (body = '') => new File([`%PDF-1.4\n1 0 obj\n<< /Type /Catalog ${body} >>\nendobj\n%%EOF\n`], 'scan.pdf', { type: 'application/pdf' })

test('a clean PDF passes the whole check', async () => {
  const r = await files.checkFile(pdf(), { kind: 'passport', by: 'mum@example.com', target: 'Maeve Demo' })
  assert.equal(typeof r, 'object')
  assert.equal((r as { mime: string }).mime, 'application/pdf')
})

test('an infected upload is refused with a plain message and written to the access log', async () => {
  const r = await files.checkFile(pdf(`/Note (${EICAR})`), { kind: 'passport', by: 'mum@example.com', target: 'Maeve Demo' })
  assert.equal(typeof r, 'string')
  assert.match(r as string, /safety check/)
  const log = await audit.recentAudit(5)
  const hit = log.find((l) => l.action === 'upload blocked by safety scan')
  assert.equal(hit?.email, 'mum@example.com')
  assert.equal(hit?.target, 'Maeve Demo')
  assert.match(hit?.detail ?? '', /EICAR/)
})

test('a passport PDF with JavaScript is refused, the same PDF as a fillable form is allowed', async () => {
  const js = pdf('/OpenAction << /S /JavaScript /JS (app.alert(1)) >>')
  assert.equal(typeof await files.checkFile(js, { kind: 'passport', by: 'a@example.com' }), 'string')
  assert.equal(typeof await files.checkFile(js, { kind: 'form', by: 'a@example.com' }), 'object')
})

test('a renamed non-PDF is still refused by the type check, before any scan', async () => {
  const r = await files.checkFile(new File(['<html><script>alert(1)</script></html>'], 'x.pdf', { type: 'application/pdf' }), { kind: 'passport' })
  assert.match(r as string, /PDF or a photo/)
})

test('a configured scanner that is down makes uploads wait rather than skip the check', async () => {
  process.env.PORTAL_CLAMD = '127.0.0.1:1' // nothing listens here
  const r = await files.checkFile(pdf(), { kind: 'passport', by: 'mum@example.com', target: 'Maeve Demo' })
  delete process.env.PORTAL_CLAMD
  assert.equal(typeof r, 'string')
  assert.match(r as string, /try again in a few minutes/)
})

test('per-student allowance and request size gate', () => {
  assert.equal(files.overQuota([], 1000), null)
  assert.match(files.overQuota(Array.from({ length: files.MAX_UPLOADS_PER_STUDENT }, () => ({ size: 1 })), 1)!, /limit on uploaded files/)
  assert.match(files.overQuota([{ size: files.MAX_BYTES_PER_STUDENT - 10 }], 100)!, /storage limit/)
  const req = (len?: string) => new Request('http://x/', { method: 'POST', headers: len ? { 'content-length': len } : {} })
  assert.equal(files.bodyTooLarge(req('1000')), false)
  assert.equal(files.bodyTooLarge(req(String(11 * 1024 * 1024))), true)
  assert.equal(files.bodyTooLarge(req()), true) // no stated size
  assert.equal(files.bodyTooLarge(req('0')), true)
})
