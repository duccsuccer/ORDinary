// Pure calendar export and share-link helpers (MASTER_PROMPT §20).
// No DOM, storage or network access: safe on server and client.

export type CalendarEvent = {
  id: string
  title: string
  start: string
  end?: string
  url?: string
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DEFAULT_TZ = 'Asia/Singapore'
const SHARE_VERSION = 1
const SHARE_MAX_TOKEN = 2048
const SHARE_MAX_IDS = 64
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function isDate(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const m = DATE_RE.exec(value)
  if (!m) return false
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

function addDays(date: string, days: number): string {
  const m = DATE_RE.exec(date)
  if (!m) return date
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days))
  const y = String(dt.getUTCFullYear()).padStart(4, '0')
  const mo = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${mo}-${d}`
}

function icsDate(date: string): string {
  return date.replace(/-/g, '')
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

// RFC 5545: content lines must not exceed 75 octets; continuations start with a space.
function foldLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return line
  const parts: string[] = []
  let current = ''
  let bytes = 0
  let limit = 75
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > limit && current !== '') {
      parts.push(current)
      current = ''
      bytes = 0
      limit = 74 // continuation lines carry a leading space
    }
    current += char
    bytes += size
  }
  if (current !== '') parts.push(current)
  return parts.join('\r\n ')
}

function stableUid(id: string): string {
  return `${id.replace(/[^A-Za-z0-9._@-]/g, '-')}@ordinary`
}

/**
 * Build an all-day ICS calendar in Asia/Singapore time.
 * `end` is inclusive: a single-day event ends the next day in DTEND (RFC 5545
 * uses exclusive all-day ends), and a window 2027-01-01..2027-01-03 becomes
 * DTSTART 20270101 / DTEND 20270104.
 */
export function calendar(events: CalendarEvent[], reminder = false): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ORDinary//Admissions Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ORDinary Admissions',
    `X-WR-TIMEZONE:${DEFAULT_TZ}`,
    'BEGIN:VTIMEZONE',
    `TZID:${DEFAULT_TZ}`,
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0800',
    'TZOFFSETTO:+0800',
    'TZNAME:SGT',
    'END:STANDARD',
    'END:VTIMEZONE',
  ]

  const seen = new Set<string>()
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || typeof event !== 'object') continue
    if (typeof event.id !== 'string' || event.id.trim() === '') continue
    if (typeof event.title !== 'string' || event.title.trim() === '') continue
    if (!isDate(event.start)) continue
    const uid = stableUid(event.id)
    if (seen.has(uid)) continue
    seen.add(uid)

    const end = isDate(event.end) && event.end >= event.start ? event.end : event.start
    const url = safeHttpUrl(event.url)

    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${uid}`)
    lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g,'')}`)
    lines.push(`DTSTART;VALUE=DATE:${icsDate(event.start)}`)
    lines.push(`DTEND;VALUE=DATE:${icsDate(addDays(end, 1))}`)
    lines.push(`SUMMARY:${escapeText(event.title)}`)
    if (url) lines.push(`URL:${url.replace(/\r|\n/g, '')}`)
    if (reminder) {
      lines.push('BEGIN:VALARM')
      lines.push('ACTION:DISPLAY')
      lines.push(`DESCRIPTION:${escapeText(event.title)}`)
      lines.push('TRIGGER:-P1D')
      lines.push('END:VALARM')
    }
    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

function encodeBase64Url(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]
    const b = bytes[i + 1]
    const c = bytes[i + 2]
    out += BASE64URL[a >> 2]
    out += BASE64URL[((a & 3) << 4) | ((b ?? 0) >> 4)]
    if (b !== undefined) out += BASE64URL[((b & 15) << 2) | ((c ?? 0) >> 6)]
    if (c !== undefined) out += BASE64URL[c & 63]
  }
  return out
}

function decodeBase64Url(token: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null
  if (token.length % 4 === 1) return null
  const bytes: number[] = []
  let buffer = 0
  let bits = 0
  for (const char of token) {
    buffer = (buffer << 6) | BASE64URL.indexOf(char)
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
      buffer &= (1 << bits) - 1
    }
  }
  if (bits > 0 && buffer !== 0) return null
  return Uint8Array.from(bytes)
}

/**
 * Encode university IDs into a versioned, privacy-preserving fragment URL.
 * Only IDs are shared: no ORD date, GPA, notes or progress.
 */
export function share(ids: string[]): string {
  const seen = new Set<string>()
  const clean: string[] = []
  for (const id of Array.isArray(ids) ? ids : []) {
    if (typeof id !== 'string') continue
    const value = id.trim()
    if (value === '' || seen.has(value)) continue
    seen.add(value)
    clean.push(value)
    if (clean.length >= SHARE_MAX_IDS) break
  }
  const bytes = new TextEncoder().encode(JSON.stringify({ v: SHARE_VERSION, ids: clean }))
  return `/plan#share=${encodeBase64Url(bytes)}`
}

/**
 * Decode a share fragment (`#share=...`) and keep only IDs present in `allowed`.
 * Returns null for anything malformed, unsupported or over the size limits.
 */
export function readShare(hash: string, allowed: string[]): string[] | null {
  if (typeof hash !== 'string') return null
  const fragment = hash.includes('#') ? hash.slice(hash.lastIndexOf('#') + 1) : hash
  if (!fragment.startsWith('share=')) return null
  const token = fragment.slice('share='.length)
  if (token === '' || token.length > SHARE_MAX_TOKEN) return null

  const bytes = decodeBase64Url(token)
  if (!bytes || bytes.length === 0) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const payload = parsed as { v?: unknown; ids?: unknown }
  if (payload.v !== SHARE_VERSION) return null
  if (!Array.isArray(payload.ids) || payload.ids.length > SHARE_MAX_IDS) return null
  if (!payload.ids.every((id): id is string => typeof id === 'string')) return null

  const allow = new Set((Array.isArray(allowed) ? allowed : []).filter((id): id is string => typeof id === 'string'))
  const out: string[] = []
  const seen = new Set<string>()
  for (const id of payload.ids) {
    if (!allow.has(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}
