import 'server-only'
import { mkdir, readFile, writeFile, unlink, rm } from 'fs/promises'
import { join } from 'path'
import { DIR } from './store'
import { encrypt, decrypt } from './crypto'

// Private file storage for the family dashboard. Files live under
// PORTAL_DATA_DIR (outside the public web folder) and are only ever served by
// /portal/file/<id>/, which checks the visitor is allowed to see them.

export const MAX_BYTES = 10 * 1024 * 1024 // 10 MB — a phone photo or scanned PDF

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

/** Validates an uploaded File; returns an error message for the family, or the checked file. */
export async function checkFile(file: File | null, imagesOnly = false): Promise<CheckedFile | string> {
  if (!file || file.size === 0) return 'Please choose a file to upload.'
  if (file.size > MAX_BYTES) return 'That file is larger than 10 MB. Please upload a smaller photo or PDF.'
  const buf = Buffer.from(await file.arrayBuffer())
  const mime = sniff(buf)
  if (!mime || !ALLOWED[mime]) return 'Please upload a PDF or a photo (JPG, PNG, HEIC).'
  if (imagesOnly && mime === 'application/pdf') return 'Please upload a photo (JPG, PNG or HEIC), not a PDF.'
  const safeName = (file.name || `upload.${ALLOWED[mime]}`).replace(/[^\w.\- ()]+/g, '_').slice(-120)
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
