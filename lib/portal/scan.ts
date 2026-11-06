import 'server-only'
import net from 'net'
import { inflateSync } from 'zlib'

// Safety check for every file a family or staff member uploads, run after the type check in files.ts
// and before anything is saved.
//
// 1. Built-in checks (always on, no setup): the EICAR test file, scripts hidden in photos, and PDFs
//    that carry programs: embedded files, launch actions, multimedia and, except in forms (some
//    fillable forms legitimately use JavaScript), JavaScript. PDFs are inspected inside their
//    compressed streams too, and names written with #-escapes (/Java#53cript) are decoded first.
// 2. ClamAV (optional, recommended): set PORTAL_CLAMD to the ClamAV daemon's address and every file
//    is also streamed to it:
//      PORTAL_CLAMD=unix:/var/run/clamd.scan/clamd.sock     (or)     PORTAL_CLAMD=127.0.0.1:3310
//    If ClamAV is configured but can't be reached, the upload is refused rather than let through
//    unchecked. See PORTAL.md → Virus scanning.

export type ScanVerdict =
  | { ok: true; scanner: 'builtin' | 'clamd' }
  | { ok: false; scanner: 'builtin' | 'clamd'; threat: string; message: string; unavailable?: boolean }

const BLOCKED = 'That file didn’t pass our safety check. Please upload a regular photo or scanned PDF, or call 855-IRISH-LIFE.'
const UNAVAILABLE = 'We couldn’t check that file just now. Please try again in a few minutes, or call 855-IRISH-LIFE.'

const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'

// ── Built-in checks ──

/** PDF features that run programs or carry files. A scanned passport or insurance card has none of them. */
const PDF_ALWAYS: [RegExp, string][] = [
  [/\/Launch(?![A-Za-z0-9])/, 'PDF launch action'],
  [/\/EmbeddedFiles?(?![A-Za-z0-9])/, 'PDF embedded file'],
  [/\/RichMedia(?![A-Za-z0-9])/, 'PDF multimedia'],
  [/\/ImportData(?![A-Za-z0-9])/, 'PDF import action'],
]
const PDF_SCRIPT: [RegExp, string][] = [
  [/\/JavaScript(?![A-Za-z0-9])/, 'PDF JavaScript'],
  [/\/JS(?![A-Za-z0-9])/, 'PDF JavaScript'],
]

/** Turns /Java#53cript into /JavaScript, the way a PDF reader does. */
const unescapeNames = (s: string) => s.replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))

function pdfThreat(text: string, allowScripts: boolean): string | null {
  const t = unescapeNames(text)
  for (const [re, name] of [...PDF_ALWAYS, ...(allowScripts ? [] : PDF_SCRIPT)]) if (re.test(t)) return name
  return null
}

const MAX_STREAMS = 400
const MAX_INFLATED_EACH = 8 * 1024 * 1024
const MAX_INFLATED_TOTAL = 48 * 1024 * 1024

/** The text inside a PDF's compressed streams, where object streams hide the same features. */
function* pdfStreams(buf: Buffer): Generator<string> {
  const text = buf.toString('latin1')
  let from = 0, count = 0, total = 0
  while (count < MAX_STREAMS && total < MAX_INFLATED_TOTAL) {
    const s = text.indexOf('stream', from)
    if (s < 0) break
    const e = text.indexOf('endstream', s + 6)
    if (e < 0) break
    from = e + 9
    // "stream" is followed by CRLF or LF, then the data.
    let start = s + 6
    if (text[start] === '\r') start++
    if (text[start] === '\n') start++
    if (e - start < 16) continue
    count++
    try {
      const out = inflateSync(buf.subarray(start, e), { maxOutputLength: MAX_INFLATED_EACH })
      total += out.length
      yield out.toString('latin1')
    } catch { /* not a Flate stream (a JPEG, say), or too big to bother: skip */ }
  }
}

export function scanBuiltin(buf: Buffer, opts: { mime: string; kind?: string }): { threat: string } | null {
  const head = buf.toString('latin1')
  if (head.includes(EICAR)) return { threat: 'EICAR test file' }

  if (opts.mime === 'application/pdf') {
    // Fillable forms may use JavaScript for field formatting; nothing else may.
    const allowScripts = opts.kind === 'form'
    const direct = pdfThreat(head, allowScripts)
    if (direct) return { threat: direct }
    for (const inner of pdfStreams(buf)) {
      if (inner.includes(EICAR)) return { threat: 'EICAR test file' }
      const found = pdfThreat(inner, allowScripts)
      if (found) return { threat: `${found} (inside a compressed object)` }
    }
    return null
  }

  // A photo has no business containing a web page or a server script.
  if (/<script[\s>]|<\?php|<iframe[\s>]/i.test(head)) return { threat: 'script hidden in an image' }
  return null
}

// ── ClamAV (clamd) ──

type Target = { path: string } | { host: string; port: number }

export function clamdTarget(): Target | null {
  const v = (process.env.PORTAL_CLAMD || '').trim()
  if (!v) return null
  if (v.startsWith('unix:')) return { path: v.slice(5) }
  const [host, port] = v.split(':')
  return { host: host || '127.0.0.1', port: Number(port) || 3310 }
}

/** Streams the file to clamd (the INSTREAM command) and returns its answer. Throws if clamd can't be used. */
export function clamdScan(buf: Buffer, target: Target, timeoutMs = 30_000): Promise<{ infected: boolean; threat?: string }> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(target)
    let answer = ''
    let done = false
    const finish = (fn: () => void) => { if (!done) { done = true; clearTimeout(timer); socket.destroy(); fn() } }
    const timer = setTimeout(() => finish(() => reject(new Error('clamd timed out'))), timeoutMs)

    socket.on('error', (e) => finish(() => reject(e)))
    socket.on('data', (d) => {
      answer += d.toString('utf8')
      if (answer.includes('\0') || answer.includes('\n')) {
        const line = answer.split(/[\0\n]/)[0].trim()
        const found = /^stream: (.+) FOUND$/.exec(line)
        if (found) return finish(() => resolve({ infected: true, threat: found[1] }))
        if (line === 'stream: OK') return finish(() => resolve({ infected: false }))
        finish(() => reject(new Error(`clamd said: ${line.slice(0, 120)}`)))
      }
    })
    socket.on('close', () => finish(() => reject(new Error('clamd closed the connection without an answer'))))

    socket.on('connect', () => {
      // zINSTREAM\0, then chunks as <4-byte big-endian length><bytes>, then a zero-length chunk.
      const parts: Buffer[] = [Buffer.from('zINSTREAM\0')]
      const CHUNK = 64 * 1024
      for (let i = 0; i < buf.length; i += CHUNK) {
        const piece = buf.subarray(i, i + CHUNK)
        const len = Buffer.alloc(4)
        len.writeUInt32BE(piece.length)
        parts.push(len, piece)
      }
      parts.push(Buffer.alloc(4))
      socket.write(Buffer.concat(parts))
    })
  })
}

// ── Together ──

export async function scanUpload(buf: Buffer, opts: { mime: string; kind?: string }): Promise<ScanVerdict> {
  const local = scanBuiltin(buf, opts)
  if (local) return { ok: false, scanner: 'builtin', threat: local.threat, message: BLOCKED }

  const target = clamdTarget()
  if (!target) return { ok: true, scanner: 'builtin' }
  try {
    const r = await clamdScan(buf, target)
    if (r.infected) return { ok: false, scanner: 'clamd', threat: r.threat ?? 'infected', message: BLOCKED }
    return { ok: true, scanner: 'clamd' }
  } catch (e) {
    console.error('[portal] virus scanner unavailable', (e as Error).message)
    // Configured but not answering: refuse rather than accept a file nobody checked.
    return { ok: false, scanner: 'clamd', threat: `scanner unavailable: ${(e as Error).message}`, message: UNAVAILABLE, unavailable: true }
  }
}

/** For files that aren't PDFs or photos (the applicant spreadsheet): the EICAR check and ClamAV, if configured. */
export async function scanOther(buf: Buffer): Promise<ScanVerdict> {
  if (buf.toString('latin1').includes(EICAR)) return { ok: false, scanner: 'builtin', threat: 'EICAR test file', message: BLOCKED }
  const target = clamdTarget()
  if (!target) return { ok: true, scanner: 'builtin' }
  try {
    const r = await clamdScan(buf, target)
    return r.infected ? { ok: false, scanner: 'clamd', threat: r.threat ?? 'infected', message: BLOCKED } : { ok: true, scanner: 'clamd' }
  } catch (e) {
    console.error('[portal] virus scanner unavailable', (e as Error).message)
    return { ok: false, scanner: 'clamd', threat: `scanner unavailable: ${(e as Error).message}`, message: UNAVAILABLE, unavailable: true }
  }
}
