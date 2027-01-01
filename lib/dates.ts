// ISO calendar days use UTC arithmetic, regardless of the browser's time zone.
export const DAY_MS = 86_400_000
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'] as const
const sg = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Singapore' })
export const singaporeToday = () => sg.format(new Date())

const sgTimestamp = new Intl.DateTimeFormat('en-SG', { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' })
export function formatSingaporeTimestamp(iso: string): string {
  const parsed = new Date(iso)
  return Number.isFinite(parsed.getTime()) ? sgTimestamp.format(parsed) : iso
}

// Verify the round trip because Date.parse normalizes impossible days like 2027-02-29.
export function parseIsoDate(value: unknown): number | null {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null
  const ms = Date.parse(value)
  return Number.isFinite(ms) && isoFromMs(ms) === value ? ms : null
}

export function isValidIsoDate(value: unknown): value is string {
  return parseIsoDate(value) !== null
}

function isoFromMs(ms: number): string {
  return new Date(ms).toISOString().split('T')[0]
}

export function addDays(date: string, days: number): string {
  return isoFromMs(Date.parse(date) + Math.trunc(days) * DAY_MS)
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: string, to: string): number | null {
  const a = parseIsoDate(from)
  const b = parseIsoDate(to)
  if (a === null || b === null) return null
  return Math.round((b - a) / DAY_MS)
}

export function addDaysIso(date: string, days: number): string | null {
  const ms = parseIsoDate(date)
  if (ms === null || !Number.isFinite(days)) return null
  const result = ms + Math.trunc(days) * DAY_MS
  return result >= Date.UTC(1000, 0, 1) && result < Date.UTC(10000, 0, 1) ? isoFromMs(result) : null
}

/** Add calendar months, clamping to the last day of the target month. */
export function shiftMonthsIso(date: string, months: number): string | null {
  const ms = parseIsoDate(date)
  if (ms === null || !Number.isFinite(months)) return null
  const d = new Date(ms)
  const totalMonths = d.getUTCFullYear() * 12 + d.getUTCMonth() + Math.trunc(months)
  const year = Math.floor(totalMonths / 12)
  const month = ((totalMonths % 12) + 12) % 12
  if (year < 1000 || year > 9999) return null
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const day = Math.min(d.getUTCDate(), lastDay)
  return isoFromMs(Date.UTC(year, month, day))
}

export function formatDisplayDate(date: string | null | undefined): string {
  const ms = parseIsoDate(date)
  if (ms === null) return 'Not published'
  const d = new Date(ms)
  return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`
}

// Only an explicit results-release rule can stand in for a fixed opening date.
export function applicationWindow(school: { open?: string; close?: string; resultsRelease?: boolean }) {
  const { open, close, resultsRelease } = school
  if (isValidIsoDate(close)) {
    if (resultsRelease === true && open === undefined) return { open: null, close }
    if (!resultsRelease && isValidIsoDate(open) && open <= close) return { open, close }
  }
  return { open: null, close: null }
}
