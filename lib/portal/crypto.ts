import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto'

// Encryption at rest for everything the family dashboard stores: the data file
// (payments, medical details) and every uploaded document (passports, photos).
// AES-256-GCM with a random IV per write. The key lives in PORTAL_ENCRYPTION_KEY,
// which is kept apart from PORTAL_DATA_DIR — so a copy of the data folder or a
// backup is unreadable without it.
//
// Generate a key once with:  openssl rand -base64 32
// Losing the key means losing the data, so store a copy somewhere safe (e.g. the
// office password manager).

const MAGIC = Buffer.from('ILEENC1\0') // marks an encrypted file

function key(): Buffer | null {
  const k = process.env.PORTAL_ENCRYPTION_KEY
  if (!k) {
    if (process.env.NODE_ENV === 'production') throw new Error('PORTAL_ENCRYPTION_KEY is not set')
    return null // development: store plain files
  }
  const raw = Buffer.from(k, 'base64')
  return raw.length === 32 ? raw : createHash('sha256').update(k).digest()
}

export function encrypt(plain: Buffer): Buffer {
  const k = key()
  if (!k) return plain
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', k, iv)
  const body = Buffer.concat([c.update(plain), c.final()])
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body])
}

export function decrypt(stored: Buffer): Buffer {
  if (!stored.subarray(0, MAGIC.length).equals(MAGIC)) return stored // written before encryption was turned on
  const k = key()
  if (!k) throw new Error('This data is encrypted but PORTAL_ENCRYPTION_KEY is not set')
  const iv = stored.subarray(8, 20)
  const tag = stored.subarray(20, 36)
  const d = createDecipheriv('aes-256-gcm', k, iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(stored.subarray(36)), d.final()])
}
