import { join } from 'path'

/** Where uploaded files (and the old JSON data file, if any) live. Keep it outside the app folder in production. */
export const DIR = process.env.PORTAL_DATA_DIR || join(process.cwd(), '.data')
