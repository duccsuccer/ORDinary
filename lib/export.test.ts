import { describe, expect, it } from 'vitest'
import { calendar, readShare, share } from './export'

const unfold = (ics: string) => ics.replace(/\r\n /g, '')

describe('calendar', () => {
  it('wraps events in a valid all-day SG calendar with CRLF endings', () => {
    const ics = calendar([
      { id: 'nus-open', title: 'NUS applications open', start: '2027-01-15' },
    ])
    expect(ics.endsWith('\r\n')).toBe(true)
    expect(ics).not.toMatch(/[^\r]\n/)
    expect(ics).toContain('BEGIN:VCALENDAR\r\n')
    expect(ics).toContain('VERSION:2.0\r\n')
    expect(ics).toContain('X-WR-TIMEZONE:Asia/Singapore\r\n')
    expect(ics).toContain('TZID:Asia/Singapore\r\n')
    expect(ics).toContain('DTSTART;VALUE=DATE:20270115\r\n')
    expect(ics).toContain('DTEND;VALUE=DATE:20270116\r\n')
    expect(ics).toContain('UID:nus-open@ordinary\r\n')
    expect(ics).toContain('SUMMARY:NUS applications open\r\n')
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })

  it('treats end as inclusive for multi-day windows and handles leap years', () => {
    const ics = calendar([
      { id: 'window', title: 'Window', start: '2028-02-28', end: '2028-02-29' },
      { id: 'leap-window', title: 'Leap window', start: '2027-12-30', end: '2027-12-31' },
    ])
    expect(ics).toContain('DTSTART;VALUE=DATE:20280228\r\nDTEND;VALUE=DATE:20280301\r\n')
    expect(ics).toContain('DTSTART;VALUE=DATE:20271230\r\nDTEND;VALUE=DATE:20280101\r\n')
  })

  it('omits reminders unless requested and adds one alarm per event when enabled', () => {
    const events = [{ id: 'a', title: 'Event A', start: '2027-03-01' }]
    expect(calendar(events)).not.toContain('BEGIN:VALARM')
    const withReminder = calendar(events, true)
    expect((withReminder.match(/BEGIN:VALARM/g) ?? []).length).toBe(1)
    expect(withReminder).toContain('TRIGGER:-P1D\r\n')
    expect(withReminder).toContain('ACTION:DISPLAY\r\n')
  })

  it('escapes text and only includes safe http(s) URLs', () => {
    const ics = unfold(
      calendar([
        {
          id: 'x',
          title: 'A, B; C\\D\nnext',
          start: '2027-04-01',
          url: 'https://example.edu/admissions?a=1&b=2',
        },
        { id: 'bad', title: 'Bad URL', start: '2027-04-02', url: 'javascript:alert(1)' },
      ]),
    )
    expect(ics).toContain('SUMMARY:A\\, B\\; C\\\\D\\nnext\r\n')
    expect(ics).toContain('URL:https://example.edu/admissions?a=1&b=2\r\n')
    expect(ics).not.toContain('javascript:')
  })

  it('skips invalid events, clamps reversed ranges and keeps one UID per id', () => {
    const ics = calendar([
      { id: '', title: 'No id', start: '2027-01-01' },
      { id: 'no-title', title: '  ', start: '2027-01-01' },
      { id: 'bad-date', title: 'Bad date', start: '2027-02-30' },
      { id: 'bad-month', title: 'Bad month', start: '2027-13-01' },
      { id: 'rev', title: 'Reversed', start: '2027-05-10', end: '2027-05-01' },
      { id: 'rev', title: 'Duplicate', start: '2027-06-01' },
    ])
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(1)
    expect(ics).toContain('DTSTART;VALUE=DATE:20270510\r\nDTEND;VALUE=DATE:20270511\r\n')
    expect(ics).not.toContain('Duplicate')
  })

  it('folds long lines to 75 octets with continuation spaces', () => {
    const longTitle = 'A'.repeat(200)
    const ics = calendar([{ id: 'long', title: longTitle, start: '2027-07-01' }])
    expect(ics).toMatch(/\r\n /)
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    }
    expect(unfold(ics)).toContain(`SUMMARY:${longTitle}\r\n`)
  })
})

describe('share', () => {
  it('encodes a versioned fragment URL and round-trips allowed ids', () => {
    const url = share(['NUS', 'NTU', 'NUS', 'SMU'])
    expect(url).toMatch(/^\/plan#share=[A-Za-z0-9_-]+$/)
    expect(url).not.toContain('ORD')
    expect(url).not.toContain('[')
    expect(readShare(url.slice(url.indexOf('#')), ['NUS', 'NTU', 'SUTD'])).toEqual(['NUS', 'NTU'])
    expect(readShare(url.slice(url.indexOf('#') + 1), ['NUS', 'NTU'])).toEqual(['NUS', 'NTU'])
  })

  it('returns an empty list when no shared ids are allowed', () => {
    const hash = '#' + share(['NUS']).split('#')[1]
    expect(readShare(hash, [])).toEqual([])
    expect(readShare(hash, ['NTU'])).toEqual([])
  })

  it('rejects malformed or unsupported payloads', () => {
    expect(readShare('', ['NUS'])).toBeNull()
    expect(readShare('#share=', ['NUS'])).toBeNull()
    expect(readShare('#other=abc', ['NUS'])).toBeNull()
    expect(readShare('share=!!!', ['NUS'])).toBeNull()
    expect(readShare('#share=a', ['NUS'])).toBeNull()
    expect(readShare('#share=' + 'A'.repeat(2049), ['NUS'])).toBeNull()
    const wrongVersion = btoa(JSON.stringify({ v: 2, ids: ['NUS'] }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
    expect(readShare('#share=' + wrongVersion, ['NUS'])).toBeNull()
  })

  it('rejects non-array, non-string and oversized id payloads', () => {
    const encode = (value: unknown) =>
      '#share=' +
      btoa(JSON.stringify(value))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    expect(readShare(encode({ v: 1, ids: 'NUS' }), ['NUS'])).toBeNull()
    expect(readShare(encode({ v: 1, ids: [1] }), ['NUS'])).toBeNull()
    expect(readShare(encode({ v: 1, ids: ['__proto__'] }), ['NUS'])).toEqual([])
    expect(readShare(encode({ v: 1, ids: Array(65).fill('NUS') }), ['NUS'])).toBeNull()
    expect(readShare(encode('not an object'), ['NUS'])).toBeNull()
  })

  it('handles non-ASCII ids without throwing', () => {
    const url = share(['université'])
    const hash = url.slice(url.indexOf('#'))
    expect(readShare(hash, ['université'])).toEqual(['université'])
  })
})
