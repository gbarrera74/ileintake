// The upcoming program — change these each year and every banner, footer,
// and countdown on the site follows.
export const PROGRAM = {
  year: 2027,
  departs: '2027-06-28', // group flight from Boston Logan (BOS)
  returns: '2027-07-23',
  /** Shown as written, e.g. "June 28 – July 23, 2027". */
  label: 'June 28 – July 23, 2027',
  days: 25,
} as const

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** '2027-06-28' → { weekday: 'Monday', month: 'June', day: 28, year: 2027 } (calendar date, no time zone shift). */
export function parts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return { weekday: DAYS[dt.getUTCDay()], month: MONTHS[m - 1], day: d, year: y }
}
