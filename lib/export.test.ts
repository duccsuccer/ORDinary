import { expect, it, vi } from 'vitest'
import { calendar, readShare, share } from './export'

// TextEncoder-based reference for the original foldLine, pinning exact RFC 5545 output.
function referenceFold(line: string): string {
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
      limit = 74
    }
    current += char
    bytes += size
  }
  if (current !== '') parts.push(current)
  return parts.join('\r\n ')
}

it('exports safe, distinct all-day events with exclusive ends and opt-in reminders', () => {
  const title = 'A, B; C\\D\n' + '📚'.repeat(48)
  const events = [
    { id: 'a b', title, start: '2028-02-28', end: '2028-02-29', url: 'https://nus.edu.sg/' },
    { id: 'a-b', title: 'Reversed', start: '2027-12-31', end: '2027-12-30', url: 'javascript:alert(1)' },
    { id: 'a~0020b', title: 'Literal escape', start: '2027-01-01' },
    { id: '文☀', title: 'Unicode ID', start: '2027-01-01' },
    { id: 'a b', title: 'Duplicate', start: '2027-01-01' },
    { id: 'invalid', title: 'Impossible', start: '2027-02-29' },
    { id: 'overflow', title: 'No exclusive end', start: '9999-12-31' },
  ]
  const ics = calendar(events, true)
  expect(ics).toContain('X-WR-TIMEZONE:Asia/Singapore\r\n')
  expect(ics).toContain('DTSTART;VALUE=DATE:20280228\r\nDTEND;VALUE=DATE:20280301\r\n')
  expect(ics).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101\r\n')
  expect(ics).toContain('URL:https://nus.edu.sg/')
  expect(ics).not.toMatch(/Duplicate|javascript:|[^\r]\n/)
  expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:A\\, B\\; C\\\\D\\n' + '📚'.repeat(48))
  expect(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75)).toBe(true)
  expect(new Set(ics.match(/^UID:.+/gm)).size).toBe(4)
  expect(ics.match(/TRIGGER:-P1D/g)).toHaveLength(4)
  expect(calendar(events)).not.toContain('BEGIN:VALARM')
})

it('folds exact RFC boundaries at 75/74 octets without splitting code points', () => {
  const summary = (title: string) => calendar([{ id: 'x', title, start: '2027-01-01' }])
  expect(summary('A'.repeat(67))).toContain('SUMMARY:' + 'A'.repeat(67) + '\r\n')
  expect(summary('A'.repeat(68))).toContain('SUMMARY:' + 'A'.repeat(67) + '\r\n A\r\n')
  expect(summary('A'.repeat(66) + '📚')).toContain('SUMMARY:' + 'A'.repeat(66) + '\r\n 📚\r\n')
})

it('matches TextEncoder folding across UTF-8 widths and surrogates with zero encode calls', () => {
  const corpus = [
    'A'.repeat(74), 'A'.repeat(75), 'A'.repeat(76), 'A'.repeat(160),
    'é'.repeat(40), '文☀'.repeat(40), '📚'.repeat(48),
    'A'.repeat(74) + '📚' + 'é'.repeat(20),
    'A'.repeat(73) + '☀' + '\uD83D' + 'B'.repeat(10),
    '\uDE00' + '文'.repeat(30) + '\uD83D',
    'A, B; C\\D\n' + '📚'.repeat(48),
    'é\uD83D😀\uDE00☀'.repeat(30),
  ]
  const spy = vi.spyOn(TextEncoder.prototype, 'encode')
  try {
    for (const title of corpus) {
      spy.mockClear()
      const ics = calendar([{ id: 'u', title, start: '2027-01-01' }], true)
      expect(spy).not.toHaveBeenCalled()
      const escaped = title.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,')
      expect(ics).toContain(referenceFold('SUMMARY:' + escaped) + '\r\n')
      expect(ics).toContain(referenceFold('DESCRIPTION:' + escaped) + '\r\n')
      expect(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75)).toBe(true)
    }
  } finally {
    spy.mockRestore()
  }
})

it('shares only ordered unique IDs and rejects malformed or oversized shortlists', () => {
  const url = share(['NTU', 'NUS', 'NTU', 'SMU'])
  expect(url).toMatch(/^\/plan#share=[A-Za-z0-9_-]+$/)
  expect(JSON.parse(Buffer.from(url.split('=')[1], 'base64url').toString())).toEqual({
    v: 1, ids: ['NTU', 'NUS', 'SMU'],
  })
  expect(readShare(url, ['NUS', 'NTU'])).toEqual(['NTU', 'NUS'])
  expect(readShare(share(['université']), ['université'])).toEqual(['université'])
  expect(readShare(url, [])).toEqual([])
  const encode = (v: number, ids: unknown) => '#share=' + Buffer.from(JSON.stringify({ v, ids })).toString('base64url')
  expect(readShare('#share=!!!', [])).toBeNull()
  expect(readShare(encode(2, ['NUS']), [])).toBeNull()
  expect(readShare(encode(1, [1]), [])).toBeNull()
  expect(readShare(encode(1, Array(65).fill('NUS')), [])).toBeNull()
  expect(readShare('#share=' + 'A'.repeat(2049), [])).toBeNull()
  expect(() => share(['x'.repeat(2048)])).toThrow(RangeError)
  expect(() => share(Array.from({ length: 65 }, (_, i) => String(i)))).toThrow(RangeError)
})
