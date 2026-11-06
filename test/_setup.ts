// Shared by the tests: points the portal at a throwaway MariaDB database and empties it.
// Needs a local MariaDB where the current user (or PORTAL_DB_USER) may use a database called test_ile_portal_ci.
import mysql from 'mysql2/promise'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

export const TEST_DB = process.env.PORTAL_DB_NAME || 'test_ile_portal_ci'

export function configure() {
  ;(process.env as Record<string, string>).NODE_ENV = 'test'
  process.env.PORTAL_DB_NAME = TEST_DB
  process.env.PORTAL_DATA_DIR ||= mkdtempSync(join(tmpdir(), 'ile-portal-test-'))
  process.env.PORTAL_ENCRYPTION_KEY ||= 'test-only-encryption-key-test-only-1234'
  process.env.PORTAL_SECRET ||= 'test-only-secret'
}

export async function emptyDatabase() {
  const conn = await mysql.createConnection({
    host: process.env.PORTAL_DB_HOST || '127.0.0.1', port: Number(process.env.PORTAL_DB_PORT) || 3306,
    user: process.env.PORTAL_DB_USER ?? '', password: process.env.PORTAL_DB_PASSWORD, database: TEST_DB,
  })
  const [tables] = await conn.query<mysql.RowDataPacket[]>('SHOW TABLES')
  await conn.query('SET FOREIGN_KEY_CHECKS = 0')
  for (const t of tables) await conn.query(`DROP TABLE \`${Object.values(t)[0]}\``)
  await conn.end()
}
