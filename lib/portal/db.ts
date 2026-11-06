import 'server-only'
import mysql, { type Pool, type PoolConnection, type PoolOptions, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise'

// MariaDB connection for the family dashboard. Everything the dashboard stores
// (records, sessions, sign-in codes, rate limits, the access log) lives in one
// database, so any number of app processes can share it safely.
//
// Server environment (either the URL or the separate settings):
//   PORTAL_DB_URL       mysql://user:password@127.0.0.1:3306/ile_portal
//   PORTAL_DB_HOST      default 127.0.0.1
//   PORTAL_DB_PORT      default 3306
//   PORTAL_DB_SOCKET    unix socket path (used instead of host/port when set)
//   PORTAL_DB_USER / PORTAL_DB_PASSWORD / PORTAL_DB_NAME
//
// In development with nothing set, it connects to the local MariaDB's
// `test_ile_portal` database as the anonymous user (no password).
// Production refuses to start without a database name.

type G = typeof globalThis & { __ilePool?: Pool; __ileSchema?: Promise<void> }
const g = globalThis as G

function options(): PoolOptions {
  const common: PoolOptions = {
    charset: 'utf8mb4',
    connectionLimit: Number(process.env.PORTAL_DB_POOL) || 8,
    waitForConnections: true,
    supportBigNumbers: true,
    bigNumberStrings: false,
    timezone: 'Z',
    connectTimeout: 10_000,
    enableKeepAlive: true,
  }
  const url = process.env.PORTAL_DB_URL
  if (url) return { ...common, uri: url }
  const database = process.env.PORTAL_DB_NAME || (process.env.NODE_ENV === 'production' ? '' : 'test_ile_portal')
  if (!database) throw new Error('PORTAL_DB_URL (or PORTAL_DB_NAME) is not set')
  return {
    ...common,
    database,
    user: process.env.PORTAL_DB_USER ?? (process.env.NODE_ENV === 'production' ? undefined : ''),
    password: process.env.PORTAL_DB_PASSWORD,
    ...(process.env.PORTAL_DB_SOCKET
      ? { socketPath: process.env.PORTAL_DB_SOCKET }
      : { host: process.env.PORTAL_DB_HOST || '127.0.0.1', port: Number(process.env.PORTAL_DB_PORT) || 3306 }),
  }
}

export function pool(): Pool {
  return (g.__ilePool ??= mysql.createPool(options()))
}

/** Schema changes, applied once each, in order. Never edit an entry that has shipped: add a new one. */
const MIGRATIONS: string[][] = [
  [
    // One row per record (trip, enrollment, donation, staff login, campaign…). `data` is the record as
    // JSON, encrypted with PORTAL_ENCRYPTION_KEY, so a database dump or backup is unreadable without the key.
    `CREATE TABLE records (
       kind VARCHAR(24) NOT NULL,
       id VARCHAR(190) NOT NULL,
       pos INT NOT NULL DEFAULT 0,
       data MEDIUMBLOB NOT NULL,
       updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
       PRIMARY KEY (kind, id)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    // Emailed sign-in links, staff password links and the half-finished staff sign-in (password done, code pending).
    `CREATE TABLE auth_tokens (
       hash CHAR(64) NOT NULL PRIMARY KEY,
       email VARCHAR(254) NOT NULL,
       scope VARCHAR(24) NOT NULL,
       exp BIGINT NOT NULL,
       meta TEXT NULL,
       INDEX (exp)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    `CREATE TABLE login_codes (
       email VARCHAR(254) NOT NULL PRIMARY KEY,
       hash VARCHAR(64) NOT NULL,
       exp BIGINT NOT NULL,
       tries INT NOT NULL DEFAULT 0
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    // Fixed-window counters behind every sign-in throttle. They survive restarts and deploys.
    `CREATE TABLE rate_limits (
       k VARCHAR(190) NOT NULL PRIMARY KEY,
       hits INT NOT NULL,
       window_start BIGINT NOT NULL,
       INDEX (window_start)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    // Signed-in browsers. The cookie holds a random id; only its hash is stored, so a copy of the table can't be used to sign in.
    `CREATE TABLE sessions (
       id CHAR(64) NOT NULL PRIMARY KEY,
       scope VARCHAR(10) NOT NULL,
       email VARCHAR(254) NOT NULL,
       created BIGINT NOT NULL,
       last_seen BIGINT NOT NULL,
       expires BIGINT NOT NULL,
       ua VARCHAR(200) NULL,
       INDEX (scope, email),
       INDEX (expires)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    // Who looked at what. `data` is encrypted like records.
    `CREATE TABLE audit_log (
       id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
       ts BIGINT NOT NULL,
       data BLOB NOT NULL,
       INDEX (ts)
     ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    // Counters: `lock` is the row every write takes, `version` changes with every write (so caches know when to reload).
    `INSERT IGNORE INTO meta (k, v) VALUES ('lock', 0), ('version', 1), ('imported', 0)`,
  ],
  [
    // When this session last passed the authenticator check (at sign-in, or again to open medical and passport records).
    `ALTER TABLE sessions ADD COLUMN mfa_at BIGINT NOT NULL DEFAULT 0`,
  ],
]

async function migrate() {
  const conn = await pool().getConnection()
  try {
    await conn.query(`CREATE TABLE IF NOT EXISTS meta (k VARCHAR(32) NOT NULL PRIMARY KEY, v BIGINT NOT NULL DEFAULT 0) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
    // Only one process migrates at a time; the others wait, then find nothing left to do.
    const [[lock]] = await conn.query<RowDataPacket[]>(`SELECT GET_LOCK('ile_portal_migrate', 60) AS got`)
    if (!lock.got) throw new Error('could not get the migration lock')
    try {
      await conn.query(`INSERT IGNORE INTO meta (k, v) VALUES ('schema', 0)`)
      const [[row]] = await conn.query<RowDataPacket[]>(`SELECT v FROM meta WHERE k = 'schema'`)
      for (let i = Number(row.v); i < MIGRATIONS.length; i++) {
        for (const statement of MIGRATIONS[i]) await conn.query(statement)
        await conn.query(`UPDATE meta SET v = ? WHERE k = 'schema'`, [i + 1])
      }
    } finally {
      await conn.query(`SELECT RELEASE_LOCK('ile_portal_migrate')`)
    }
  } finally {
    conn.release()
  }
}

/** Resolves once the tables exist. Cheap to call; the work happens once per process. */
export function dbReady(): Promise<void> {
  g.__ileSchema ??= migrate().catch((e) => { g.__ileSchema = undefined; throw e })
  return g.__ileSchema
}

export async function rows<T = RowDataPacket>(sql: string, params: unknown[] = []): Promise<T[]> {
  await dbReady()
  const [r] = await pool().query<RowDataPacket[]>(sql, params)
  return r as T[]
}

export async function exec(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  await dbReady()
  const [r] = await pool().query<ResultSetHeader>(sql, params)
  return r
}

/** Runs `fn` on one connection inside a transaction: committed if it returns, rolled back if it throws. */
export async function transaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  await dbReady()
  const conn = await pool().getConnection()
  try {
    await conn.query('SET SESSION innodb_lock_wait_timeout = 30')
    await conn.beginTransaction()
    const out = await fn(conn)
    await conn.commit()
    return out
  } catch (e) {
    await conn.rollback().catch(() => undefined)
    throw e
  } finally {
    conn.release()
  }
}

export type { PoolConnection, RowDataPacket }
