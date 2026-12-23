// Pure month-calendar helpers: no DOM, storage or network access.
import type { CalendarEvent } from '../../lib/export'

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

export type NormalizedEvent = {
  id: string
  title: string
  start: string
  end: string
  url?: string
}

export type EventKind = 'window' | 'report' | 'ord' | 'other'

export const KIND_LABELS: Record<EventKind, string> = {
  window: 'Application windows',
  report: 'Reporting dates',
  ord: 'ORD',
  other: 'Other',
}

export type Segment = {
  event: NormalizedEvent
  lane: number
  starts: boolean
  ends: boolean
}

export type DayMarkers = {
  date: string
  events: NormalizedEvent[]
  segments: Segment[]
  dots: NormalizedEvent[]
}

export type WeekMarkers = {
  dates: string[]
  lanes: number
  cells: DayMarkers[]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function utc(date: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

function toIso(date: Date): string {
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export function isValidIso(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = DATE_RE.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function addDays(date: string, days: number): string {
  const next = utc(date)
  next.setUTCDate(next.getUTCDate() + days)
  return toIso(next)
}

export function diffDays(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86400000)
}

/** Monday = 0 through Sunday = 6. */
export function weekdayIndex(date: string): number {
  return (utc(date).getUTCDay() + 6) % 7
}

export function monthOf(date: string): { year: number; month: number } {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) - 1 }
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month + delta, 1))
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() }
}

export function monthLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month]} ${year}`
}

export function formatDayLabel(date: string): string {
  const { year, month } = monthOf(date)
  return `${Number(date.slice(8, 10))} ${MONTH_NAMES[month].slice(0, 3)} ${year}`
}

export function formatRange(start: string, end: string): string {
  return start === end ? formatDayLabel(start) : `${formatDayLabel(start)} to ${formatDayLabel(end)}`
}

/** Monday-first weeks covering the month; adjacent-month days fill the edges. */
export function buildMonthGrid(year: number, month: number): string[][] {
  const first = `${String(year).padStart(4, '0')}-${pad(month + 1)}-01`
  const offset = weekdayIndex(first)
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const weekCount = Math.ceil((offset + daysInMonth) / 7)
  const start = addDays(first, -offset)
  return Array.from({ length: weekCount }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(start, week * 7 + day)),
  )
}

export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

export function normalizeEvents(events: CalendarEvent[]): NormalizedEvent[] {
  const out: NormalizedEvent[] = []
  const seen = new Set<string>()
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || typeof event !== 'object') continue
    if (typeof event.id !== 'string' || event.id.trim() === '') continue
    if (typeof event.title !== 'string' || event.title.trim() === '') continue
    if (!isValidIso(event.start)) continue
    if (seen.has(event.id)) continue
    seen.add(event.id)
    const end = isValidIso(event.end) && event.end >= event.start ? event.end : event.start
    const url = safeHttpUrl(event.url)
    out.push({ id: event.id, title: event.title.trim(), start: event.start, end, ...(url ? { url } : {}) })
  }
  return out
}

/** Leading uppercase abbreviation in the title (NUS, NTU, ORD...), else "Other". */
export function eventGroup(event: Pick<NormalizedEvent, 'title'>): string {
  const first = (event.title.trim().split(/\s+/)[0] ?? '').replace(/[^A-Za-z0-9]/g, '')
  return /^[A-Z][A-Z0-9]{1,9}$/.test(first) ? first : 'Other'
}

export function eventKind(event: Pick<NormalizedEvent, 'title'>): EventKind {
  const title = event.title.toLowerCase()
  if (/\bapplication\b|\bwindow\b/.test(title)) return 'window'
  if (/\breporting\b/.test(title)) return 'report'
  if (/\bord\b/.test(title)) return 'ord'
  return 'other'
}

export function uniqueGroups(events: NormalizedEvent[]): string[] {
  return [...new Set(events.map(eventGroup))]
}

export function uniqueKinds(events: NormalizedEvent[]): EventKind[] {
  const present = new Set(events.map(eventKind))
  return (['window', 'report', 'ord', 'other'] as const).filter((kind) => present.has(kind))
}

export function filterEvents(
  events: NormalizedEvent[],
  group: string,
  kind: EventKind | 'all',
): NormalizedEvent[] {
  return events.filter(
    (event) => (group === 'all' || eventGroup(event) === group) && (kind === 'all' || eventKind(event) === kind),
  )
}

/** Inclusive of both start and end dates. */
export function eventsOnDay(events: NormalizedEvent[], date: string): NormalizedEvent[] {
  return events
    .filter((event) => event.start <= date && date <= event.end)
    .sort(
      (a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id),
    )
}

/** First event starting on or after `from`; wraps to the earliest event when none remain. */
export function nextMilestone(
  events: NormalizedEvent[],
  from: string | null,
): { date: string; event: NormalizedEvent } | null {
  if (events.length === 0) return null
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id))
  const pick = (from ? sorted.find((event) => event.start >= from) : undefined) ?? sorted[0]
  return { date: pick.start, event: pick }
}

export function markWeek(weekDates: string[], events: NormalizedEvent[]): WeekMarkers {
  const first = weekDates[0]
  const last = weekDates[weekDates.length - 1]
  const spanning = events
    .filter((event) => event.end > event.start && event.start <= last && event.end >= first)
    .sort(
      (a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end) || a.id.localeCompare(b.id),
    )
  const laneEnds: string[] = []
  const laneById = new Map<string, number>()
  for (const event of spanning) {
    let lane = laneEnds.findIndex((end) => end < event.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(event.end)
    } else {
      laneEnds[lane] = event.end
    }
    laneById.set(event.id, lane)
  }
  const cells = weekDates.map((date) => {
    const dayEvents = eventsOnDay(events, date)
    const segments: Segment[] = []
    const dots: NormalizedEvent[] = []
    for (const event of dayEvents) {
      if (event.end > event.start) {
        segments.push({
          event,
          lane: laneById.get(event.id) ?? 0,
          starts: event.start === date,
          ends: event.end === date,
        })
      } else {
        dots.push(event)
      }
    }
    segments.sort((a, b) => a.lane - b.lane)
    return { date, events: dayEvents, segments, dots }
  })
  return { dates: weekDates, lanes: laneEnds.length, cells }
}

export function describeDay(events: NormalizedEvent[], date: string, today: string | null): string {
  const count = events.length
  const summary =
    count === 0
      ? 'no events'
      : `${count} event${count === 1 ? '' : 's'}: ${events.map((event) => event.title).join('; ')}`
  return `${formatDayLabel(date)}${date === today ? ', today' : ''}, ${summary}`
}

export function dotSummary<T>(dots: T[], max = 3): { shown: T[]; rest: number } {
  const limit = Math.max(0, max)
  return { shown: dots.slice(0, limit), rest: Math.max(0, dots.length - limit) }
}
