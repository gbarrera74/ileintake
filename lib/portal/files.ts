import 'server-only'
import { mkdir, readFile, writeFile, unlink, rm } from 'fs/promises'
import { join } from 'path'
import { DIR } from './store'
import { encrypt, decrypt } from './crypto'
import { scanUpload } from './scan'
import { audit } from './audit'

// Private file storage for the family dashboard. Files live under
// PORTAL_DATA_DIR (outside the public web folder) and are only ever served by
// /portal/file/<id>/, which checks the visitor is allowed to see them.

export const MAX_BYTES = 10 * 1024 * 1024 // 10 MB — a phone photo or scanned PDF

/** One student's uploads together: enough for forms, passport, photo and insurance, not a way to fill the disk. */
export const MAX_UPLOADS_PER_STUDENT = 40
export const MAX_BYTES_PER_STUDENT = 150 * 1024 * 1024

/**
 * Is this request's body too big to bother reading? Checked from the Content-Length header
 * before the body is loaded, so an oversized upload can't use up the server's memory.
 * A request that doesn't say how big it is (chunked) is refused too.
 */
export function bodyTooLarge(req: Request, maxFileBytes = MAX_BYTES): boolean {
  const n = Number(req.headers.get('content-length'))
  return !Number.isFinite(n) || n <= 0 || n > maxFileBytes + 256 * 1024 // room for the form's other fields
}

/** Has this student used up their allowance? Returns a message for the family, or null. */
export function overQuota(uploads: { size: number }[], incoming: number): string | null {
  if (uploads.length >= MAX_UPLOADS_PER_STUDENT) return 'This student has reached the limit on uploaded files. Please delete one that is no longer needed, or call 855-IRISH-LIFE.'
  if (uploads.reduce((n, u) => n + u.size, 0) + incoming > MAX_BYTES_PER_STUDENT) return 'This student has reached the storage limit for uploads. Please delete a large file, or call 855-IRISH-LIFE.'
  return null
}

const ALLOWED: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heic',
}

/** Checks the first bytes so a renamed file can't pass as a PDF or photo. */
function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString() === '%PDF-') return 'application/pdf'
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  if (buf.subarray(4, 8).toString() === 'ftyp' && /^(heic|heix|mif1|msf1|heif)/.test(buf.subarray(8, 12).toString())) return 'image/heic'
  return null
}

export type CheckedFile = { buf: Buffer; mime: string; fileName: string; size: number }

export type CheckOptions = {
  imagesOnly?: boolean
  /** The kind of upload (passport, form…): fillable forms may contain PDF scripts, nothing else may. */
  kind?: string
  /** Who is uploading and for whom, for the access log if the file is blocked. */
  by?: string
  target?: string
}

/** Validates an uploaded File (size, real type, then the safety scan); returns an error message for the family, or the checked file. */
export async function checkFile(file: File | null, opts: CheckOptions = {}): Promise<CheckedFile | string> {
  if (!file || file.size === 0) return 'Please choose a file to upload.'
  if (file.size > MAX_BYTES) return 'That file is larger than 10 MB. Please upload a smaller photo or PDF.'
  const buf = Buffer.from(await file.arrayBuffer())
  const mime = sniff(buf)
  if (!mime || !ALLOWED[mime]) return 'Please upload a PDF or a photo (JPG, PNG, HEIC).'
  if (opts.imagesOnly && mime === 'application/pdf') return 'Please upload a photo (JPG, PNG or HEIC), not a PDF.'
  const safeName = (file.name || `upload.${ALLOWED[mime]}`).replace(/[^\w.\- ()]+/g, '_').slice(-120)
  const verdict = await scanUpload(buf, { mime, kind: opts.kind })
  if (!verdict.ok) {
    await audit(opts.by ?? 'unknown', 'upload blocked by safety scan', opts.target, `${opts.kind ?? 'file'} ${safeName}: ${verdict.threat}`)
    return verdict.message
  }
  return { buf, mime, fileName: safeName, size: file.size }
}

const uploadPath = (enrollmentId: string, id: string) => join(DIR, 'uploads', enrollmentId.replace(/\W/g, ''), id.replace(/\W/g, ''))
const formPath = (id: string) => join(DIR, 'forms', id.replace(/\W/g, ''))

export async function saveUpload(enrollmentId: string, id: string, buf: Buffer) {
  const p = uploadPath(enrollmentId, id)
  await mkdir(join(p, '..'), { recursive: true })
  await writeFile(p, encrypt(buf), { mode: 0o600 })
}
export const readUpload = async (enrollmentId: string, id: string) => decrypt(await readFile(uploadPath(enrollmentId, id)))
export const removeUpload = (enrollmentId: string, id: string) => unlink(uploadPath(enrollmentId, id)).catch(() => undefined)

export async function saveForm(id: string, buf: Buffer) {
  await mkdir(join(DIR, 'forms'), { recursive: true })
  await writeFile(formPath(id), encrypt(buf), { mode: 0o600 })
}
export const readForm = async (id: string) => decrypt(await readFile(formPath(id)))
/** Blank form bytes: shipped with the site (content/portal-forms) or uploaded by staff. */
export const readFormFile = (f: { id: string; builtin?: string }) =>
  f.builtin ? readFile(join(process.cwd(), 'content', 'portal-forms', f.builtin.replace(/[^\w.\- ]/g, ''))) : readForm(f.id)
export const removeForm = (id: string) => unlink(formPath(id)).catch(() => undefined)

/** Deletes every file a student uploaded (used when staff remove the student). */
export const removeAllUploads = (enrollmentId: string) => rm(join(DIR, 'uploads', enrollmentId.replace(/\W/g, '')), { recursive: true, force: true })
