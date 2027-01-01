// Pure calendar export and share-link helpers.
// No DOM, storage or network access: safe on server and client.

import { addDaysIso, isValidIsoDate as isDate } from './dates'

export type CalendarEvent = {
  id: string
  title: string
  start: string
  end?: string
  url?: string
}

export type NormalizedEvent = CalendarEvent & { end: string }

// The planner, month view and ICS export must agree on the same set of events.
export function normalizeEvents(events: CalendarEvent[]): NormalizedEvent[] {
  const out: NormalizedEvent[] = []
  const seen = new Set<string>()
  for (const event of Array.isArray(events) ? events : []) {
    if (!event || typeof event !== 'object') continue
    if (typeof event.id !== 'string' || event.id.trim() === '') continue
    if (typeof event.title !== 'string' || event.title.trim() === '') continue
    if (!isDate(event.start)) continue
    if (seen.has(event.id)) continue
    const end = isDate(event.end) && event.end >= event.start ? event.end : event.start
    if (!addDaysIso(end, 1)) continue
    seen.add(event.id)
    const url = safeHttpUrl(event.url)
    out.push({ id: event.id, title: event.title.trim(), start: event.start, end, ...(url ? { url } : {}) })
  }
  return out
}

const DEFAULT_TZ = 'Asia/Singapore'
const SHARE_VERSION = 1
const SHARE_MAX_TOKEN = 2048
const SHARE_MAX_IDS = 64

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

export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}

// RFC 5545: content lines must not exceed 75 octets; continuations start with a space.
// Lone surrogates fall in 0xD800..0xDFFF and encode as U+FFFD (3 bytes), matching TextEncoder.
function utf8Width(codePoint: number): number {
  return codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4
}

function foldLine(line: string): string {
  const parts: string[] = []
  let current = ''
  let bytes = 0
  let limit = 75
  for (const char of line) {
    const size = utf8Width(char.codePointAt(0)!)
    if (bytes + size > limit && current !== '') {
      parts.push(current)
      current = ''
      bytes = 0
      limit = 74 // continuation lines carry a leading space
    }
    current += char
    bytes += size
  }
  parts.push(current)
  return parts.join('\r\n ')
}

function stableUid(id: string): string {
  // Escape UTF-16 code units, including the escape prefix, without changing existing planner IDs.
  return id.replace(/[^A-Za-z0-9._@-]/g, c => '~' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '@ordinary'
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

  for (const event of normalizeEvents(events)) {
    const uid = stableUid(event.id)
    const exclusiveEnd = addDaysIso(event.end, 1)!
    const url = event.url
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${uid}`)
    lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g,'')}`)
    lines.push(`DTSTART;VALUE=DATE:${icsDate(event.start)}`)
    lines.push(`DTEND;VALUE=DATE:${icsDate(exclusiveEnd)}`)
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
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function decodeBase64Url(token: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(token)) return null
  try {
    const binary = atob(token.replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
    // Reject non-canonical trailing bits that atob silently discards.
    return encodeBase64Url(bytes) === token ? bytes : null
  } catch {
    return null
  }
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
    if (clean.length > SHARE_MAX_IDS) throw new RangeError('Too many universities to share')
  }
  const bytes = new TextEncoder().encode(JSON.stringify({ v: SHARE_VERSION, ids: clean }))
  const token = encodeBase64Url(bytes)
  if (token.length > SHARE_MAX_TOKEN) throw new RangeError('Shortlist exceeds the link size limit')
  return `/plan#share=${token}`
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
  return [...new Set(payload.ids.filter(id => allow.has(id)))]
}
