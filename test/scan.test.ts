import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import net from 'net'
import { deflateSync } from 'zlib'
import { scanBuiltin, scanUpload, scanOther, clamdScan, clamdTarget } from '../lib/portal/scan'

const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'
const pdf = (body = '') => Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R ${body} >>\nendobj\n%%EOF\n`, 'latin1')
const jpeg = (extra = '') => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('JFIF' + 'x'.repeat(200) + extra, 'latin1')])
const pdfWithStream = (inner: string) => Buffer.concat([Buffer.from('%PDF-1.5\n4 0 obj\n<< /Type /ObjStm /Filter /FlateDecode >>\nstream\n'), deflateSync(Buffer.from(inner)), Buffer.from('\nendstream\nendobj\n%%EOF\n')])

test('a plain scanned PDF and a plain photo pass', () => {
  assert.equal(scanBuiltin(pdf(), { mime: 'application/pdf', kind: 'passport' }), null)
  assert.equal(scanBuiltin(jpeg(), { mime: 'image/jpeg', kind: 'photo' }), null)
})

test('the EICAR test file is caught in a PDF and in a photo', () => {
  assert.equal(scanBuiltin(pdf(`/Note (${EICAR})`), { mime: 'application/pdf', kind: 'passport' })?.threat, 'EICAR test file')
  assert.equal(scanBuiltin(jpeg(EICAR), { mime: 'image/jpeg' })?.threat, 'EICAR test file')
  assert.equal(scanBuiltin(pdfWithStream(EICAR), { mime: 'application/pdf', kind: 'passport' })?.threat, 'EICAR test file')
})

test('PDF JavaScript is blocked, except in fillable forms', () => {
  const js = pdf('/OpenAction << /S /JavaScript /JS (app.alert(1)) >>')
  assert.match(scanBuiltin(js, { mime: 'application/pdf', kind: 'passport' })!.threat, /JavaScript/)
  assert.match(scanBuiltin(js, { mime: 'application/pdf', kind: 'insurance' })!.threat, /JavaScript/)
  assert.equal(scanBuiltin(js, { mime: 'application/pdf', kind: 'form' }), null)
})

test('PDF programs are blocked everywhere, even in forms', () => {
  for (const body of ['/OpenAction << /S /Launch /F (cmd.exe) >>', '/Names << /EmbeddedFiles 9 0 R >>', '/Annots [ << /Subtype /RichMedia >> ]']) {
    assert.ok(scanBuiltin(pdf(body), { mime: 'application/pdf', kind: 'form' }), body)
    assert.ok(scanBuiltin(pdf(body), { mime: 'application/pdf', kind: 'passport' }), body)
  }
})

test('hiding the name with # escapes does not help', () => {
  assert.match(scanBuiltin(pdf('/Action << /S /Java#53cript /J#53 (x) >>'), { mime: 'application/pdf', kind: 'passport' })!.threat, /JavaScript/)
  assert.ok(scanBuiltin(pdf('/#4cau#6ech /F (x)'), { mime: 'application/pdf', kind: 'form' }))
})

test('hiding it in a compressed object stream does not help', () => {
  const hidden = pdfWithStream('<< /S /JavaScript /JS (this.print()) >> << /S /Launch /F (calc) >>')
  assert.match(scanBuiltin(hidden, { mime: 'application/pdf', kind: 'passport' })!.threat, /inside a compressed object/)
  assert.match(scanBuiltin(hidden, { mime: 'application/pdf', kind: 'form' })!.threat, /launch/i)
})

test('similar-looking words are not false alarms', () => {
  assert.equal(scanBuiltin(pdf('/JSONData /Javascripture /LaunchPad /EmbeddedFilesystem'), { mime: 'application/pdf', kind: 'passport' }), null)
})

test('a script or PHP tucked into a photo is blocked', () => {
  assert.equal(scanBuiltin(jpeg('<script>alert(1)</script>'), { mime: 'image/jpeg' })?.threat, 'script hidden in an image')
  assert.ok(scanBuiltin(jpeg('<?php system($_GET[1]); ?>'), { mime: 'image/jpeg' }))
  assert.equal(scanBuiltin(jpeg('<x:xmpmeta xmlns:x="adobe:ns:meta/"></x:xmpmeta>'), { mime: 'image/jpeg' }), null) // ordinary photo metadata
})

// ── ClamAV, against a stand-in daemon speaking the real INSTREAM protocol ──

type Fake = { server: net.Server; port: number; received: Buffer[]; reply: string; hang: boolean }
let fake: Fake

before(async () => {
  fake = { server: net.createServer(), port: 0, received: [], reply: 'stream: OK\0', hang: false }
  fake.server.on('connection', (sock) => {
    let buf = Buffer.alloc(0)
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      // Command, then <len><bytes> chunks until a zero length.
      const cmd = 'zINSTREAM\0'
      if (buf.length < cmd.length || buf.subarray(0, cmd.length).toString() !== cmd) return
      let p = cmd.length
      const chunks: Buffer[] = []
      while (buf.length >= p + 4) {
        const n = buf.readUInt32BE(p)
        if (n === 0) {
          fake.received = [Buffer.concat(chunks)]
          if (!fake.hang) sock.end(fake.reply)
          return
        }
        if (buf.length < p + 4 + n) return
        chunks.push(buf.subarray(p + 4, p + 4 + n))
        p += 4 + n
      }
    })
  })
  await new Promise<void>((r) => fake.server.listen(0, '127.0.0.1', r))
  fake.port = (fake.server.address() as net.AddressInfo).port
})
after(() => { fake.server.close() })

const withClamd = async <T>(value: string | undefined, fn: () => Promise<T>) => {
  const before = process.env.PORTAL_CLAMD
  if (value === undefined) delete process.env.PORTAL_CLAMD; else process.env.PORTAL_CLAMD = value
  try { return await fn() } finally { if (before === undefined) delete process.env.PORTAL_CLAMD; else process.env.PORTAL_CLAMD = before }
}

test('PORTAL_CLAMD is read as a TCP address or a unix socket', async () => {
  assert.equal(await withClamd(undefined, async () => clamdTarget()), null)
  assert.deepEqual(await withClamd('127.0.0.1:3310', async () => clamdTarget()), { host: '127.0.0.1', port: 3310 })
  assert.deepEqual(await withClamd('unix:/var/run/clamd.scan/clamd.sock', async () => clamdTarget()), { path: '/var/run/clamd.scan/clamd.sock' })
})

test('clamd: a clean file is sent whole, in the right protocol, and passes', async () => {
  fake.reply = 'stream: OK\0'
  const big = Buffer.concat([pdf(), Buffer.alloc(200_000, 7)]) // several 64 KB chunks
  const v = await withClamd(`127.0.0.1:${fake.port}`, () => scanUpload(big, { mime: 'application/pdf', kind: 'passport' }))
  assert.deepEqual(v, { ok: true, scanner: 'clamd' })
  assert.ok(fake.received[0].equals(big), 'clamd received different bytes than were uploaded')
})

test('clamd: an infection is reported and the upload blocked', async () => {
  fake.reply = 'stream: Win.Test.Malware-1 FOUND\0'
  const v = await withClamd(`127.0.0.1:${fake.port}`, () => scanUpload(pdf(), { mime: 'application/pdf', kind: 'passport' }))
  assert.equal(v.ok, false)
  assert.equal(!v.ok && v.scanner, 'clamd')
  assert.equal(!v.ok && v.threat, 'Win.Test.Malware-1')
  assert.equal(!v.ok && v.unavailable, undefined)
})

test('clamd: if it errors, or is not running, the upload is refused (fail closed)', async () => {
  fake.reply = 'INSTREAM size limit exceeded. ERROR\0'
  const errored = await withClamd(`127.0.0.1:${fake.port}`, () => scanUpload(jpeg(), { mime: 'image/jpeg' }))
  assert.equal(errored.ok, false)
  assert.equal(!errored.ok && errored.unavailable, true)

  const dead = net.createServer(); await new Promise<void>((r) => dead.listen(0, '127.0.0.1', r))
  const port = (dead.address() as net.AddressInfo).port; dead.close(); await new Promise((r) => setTimeout(r, 50))
  const down = await withClamd(`127.0.0.1:${port}`, () => scanUpload(jpeg(), { mime: 'image/jpeg' }))
  assert.equal(down.ok, false)
  assert.equal(!down.ok && down.unavailable, true)
})

test('clamd: a scanner that never answers times out instead of hanging the upload', async () => {
  fake.hang = true
  await assert.rejects(clamdScan(jpeg(), { host: '127.0.0.1', port: fake.port }, 300), /timed out/)
  fake.hang = false
})

test('without clamd configured, only the built-in checks run', async () => {
  const v = await withClamd(undefined, () => scanUpload(pdf(), { mime: 'application/pdf', kind: 'passport' }))
  assert.deepEqual(v, { ok: true, scanner: 'builtin' })
})

test('spreadsheets get the EICAR check and clamd', async () => {
  assert.equal((await withClamd(undefined, () => scanOther(Buffer.from('PK\u0003\u0004 ordinary')))).ok, true)
  assert.equal((await withClamd(undefined, () => scanOther(Buffer.from(EICAR)))).ok, false)
  fake.reply = 'stream: Xlsx.Macro FOUND\0'
  const v = await withClamd(`127.0.0.1:${fake.port}`, () => scanOther(Buffer.from('PK\u0003\u0004 data')))
  assert.equal(v.ok, false)
})
