import { expect, it } from 'vitest'
import { calendar, readShare, share } from './export'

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
