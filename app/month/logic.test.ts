import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../../lib/export'
import {
  addDays,
  buildMonthGrid,
  describeDay,
  diffDays,
  dotSummary,
  eventGroup,
  eventKind,
  eventsOnDay,
  filterEvents,
  formatDayLabel,
  formatRange,
  isValidIso,
  markWeek,
  monthLabel,
  monthOf,
  nextMilestone,
  normalizeEvents,
  safeHttpUrl,
  shiftMonth,
  uniqueGroups,
  uniqueKinds,
  weekdayIndex,
} from './logic'

const RAW: CalendarEvent[] = [
  { id: 'nus-application-window-2026-11-30', title: 'NUS application window (closes 4 Dec 2026)', start: '2026-11-30', end: '2026-12-04', url: 'https://nus.edu.sg/admissions' },
  { id: 'ntu-application-window-2026-12-02', title: 'NTU application window (closes 8 Dec 2026)', start: '2026-12-02', end: '2026-12-08', url: 'javascript:alert(1)' },
  { id: 'smu-reporting-2026-12-02', title: 'SMU reporting date (published)', start: '2026-12-02', end: '2026-12-02', url: 'https://smu.edu.sg/' },
  { id: 'ord-national-service', title: 'ORD (National Service)', start: '2026-12-06', end: '2026-12-06' },
]

describe('month date helpers', () => {
  it('validates strict ISO dates and rejects impossible or malformed ones', () => {
    expect(isValidIso('2028-02-29')).toBe(true)
    expect(isValidIso('2027-02-29')).toBe(false)
    expect(isValidIso('2026-13-01')).toBe(false)
    expect(isValidIso('2026-1-01')).toBe(false)
    expect(isValidIso('2026-12-01T00:00:00Z')).toBe(false)
    expect(isValidIso(20261201)).toBe(false)
  })

  it('adds days across month and year boundaries and counts differences', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30')
    expect(diffDays('2026-11-30', '2026-12-04')).toBe(4)
    expect(weekdayIndex('2026-11-30')).toBe(0)
    expect(weekdayIndex('2026-12-06')).toBe(6)
  })

  it('shifts months across year boundaries and formats labels', () => {
    expect(shiftMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 })
    expect(shiftMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 })
    expect(shiftMonth(2026, 0, -14)).toEqual({ year: 2024, month: 10 })
    expect(monthOf('2026-12-04')).toEqual({ year: 2026, month: 11 })
    expect(monthLabel(2026, 11)).toBe('December 2026')
    expect(formatDayLabel('2026-12-04')).toBe('4 Dec 2026')
    expect(formatRange('2026-12-04', '2026-12-04')).toBe('4 Dec 2026')
    expect(formatRange('2026-11-30', '2026-12-04')).toBe('30 Nov 2026 to 4 Dec 2026')
  })
})

describe('buildMonthGrid', () => {
  it('starts on Monday and pads with adjacent-month days', () => {
    const grid = buildMonthGrid(2026, 11)
    expect(grid).toHaveLength(5)
    expect(grid.every((week) => week.length === 7)).toBe(true)
    expect(grid[0][0]).toBe('2026-11-30')
    expect(grid[0][1]).toBe('2026-12-01')
    expect(grid[4][6]).toBe('2027-01-03')
    const cells = grid.flat()
    expect(cells.filter((date) => date.startsWith('2026-12-'))).toHaveLength(31)
  })

  it('handles a Monday-start February and a leap February', () => {
    const feb2027 = buildMonthGrid(2027, 1)
    expect(feb2027).toHaveLength(4)
    expect(feb2027[0][0]).toBe('2027-02-01')
    expect(feb2027[3][6]).toBe('2027-02-28')
    const feb2028 = buildMonthGrid(2028, 1).flat()
    expect(feb2028).toHaveLength(35)
    expect(feb2028.filter((date) => date.startsWith('2028-02-'))).toHaveLength(29)
  })
})

describe('event normalization and filters', () => {
  it('drops unsafe urls, invalid rows and duplicates, and repairs reversed ends', () => {
    const events = normalizeEvents([
      ...RAW,
      RAW[0],
      { id: 'bad-date', title: 'Bad date', start: '2026-02-30' },
      { id: 'no-title', title: '  ', start: '2026-12-01' },
      { id: 'reversed', title: 'X reversed', start: '2026-12-05', end: '2026-12-01', url: 'data:text/html,hi' },
      { id: 'blank-url', title: 'X blank', start: '2026-12-05', end: '2026-12-05', url: '   ' },
    ])
    expect(events).toHaveLength(6)
    expect(events[0].url).toBe('https://nus.edu.sg/admissions')
    expect(events[1].url).toBeUndefined()
    expect(events[4]).toMatchObject({ id: 'reversed', start: '2026-12-05', end: '2026-12-05' })
    expect(events[4].url).toBeUndefined()
    expect(events[5].end).toBe('2026-12-05')
  })

  it('accepts only http and https links', () => {
    expect(safeHttpUrl(' https://example.edu/a ')).toBe('https://example.edu/a')
    expect(safeHttpUrl('http://example.edu')).toBe('http://example.edu/')
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl('/relative')).toBeNull()
    expect(safeHttpUrl('')).toBeNull()
  })

  it('derives university groups and event kinds without inventing labels', () => {
    const events = normalizeEvents(RAW)
    expect(events.map(eventGroup)).toEqual(['NUS', 'NTU', 'SMU', 'ORD'])
    expect(events.map(eventKind)).toEqual(['window', 'window', 'report', 'ord'])
    expect(eventGroup({ title: 'local open house' })).toBe('Other')
    expect(eventKind({ title: 'local open house' })).toBe('other')
    expect(uniqueGroups(events)).toEqual(['NUS', 'NTU', 'SMU', 'ORD'])
    expect(uniqueKinds(events)).toEqual(['window', 'report', 'ord'])
  })

  it('filters by group and kind together', () => {
    const events = normalizeEvents(RAW)
    expect(filterEvents(events, 'NUS', 'all').map((event) => event.id)).toEqual([RAW[0].id])
    expect(filterEvents(events, 'all', 'window').map((event) => event.id)).toEqual([RAW[0].id, RAW[1].id])
    expect(filterEvents(events, 'NUS', 'report')).toEqual([])
    expect(filterEvents(events, 'all', 'all')).toHaveLength(4)
  })
})

describe('day lookup and markers', () => {
  const events = normalizeEvents(RAW)

  it('treats event dates as inclusive at both ends and sorts results', () => {
    expect(eventsOnDay(events, '2026-11-29')).toEqual([])
    expect(eventsOnDay(events, '2026-11-30').map((event) => event.id)).toEqual([RAW[0].id])
    expect(eventsOnDay(events, '2026-12-02').map((event) => event.id)).toEqual([RAW[0].id, RAW[1].id, RAW[2].id])
    expect(eventsOnDay(events, '2026-12-04').map((event) => event.id)).toEqual([RAW[0].id, RAW[1].id])
    expect(eventsOnDay(events, '2026-12-08').map((event) => event.id)).toEqual([RAW[1].id])
    expect(eventsOnDay(events, '2026-12-09')).toEqual([])
  })

  it('assigns overlapping durations separate lanes and clips them to the week', () => {
    const week = buildMonthGrid(2026, 11)[0]
    const marked = markWeek(week, events)
    expect(marked.lanes).toBe(2)
    expect(marked.cells[0].segments).toEqual([
      { event: events[0], lane: 0, starts: true, ends: false },
    ])
    expect(marked.cells[2].segments.map((segment) => [segment.event.id, segment.lane])).toEqual([
      [RAW[0].id, 0],
      [RAW[1].id, 1],
    ])
    expect(marked.cells[2].dots.map((event) => event.id)).toEqual([RAW[2].id])
    expect(marked.cells[4].segments.map((segment) => [segment.event.id, segment.ends])).toEqual([
      [RAW[0].id, true],
      [RAW[1].id, false],
    ])
    expect(marked.cells[6].segments.map((segment) => [segment.event.id, segment.starts, segment.ends])).toEqual([
      [RAW[1].id, false, false],
    ])
    expect(marked.cells[6].dots.map((event) => event.id)).toEqual(['ord-national-service'])
    expect(marked.cells[0].dots).toEqual([])
  })

  it('reuses a lane once the previous duration has ended', () => {
    const week = buildMonthGrid(2026, 11)[0]
    const extra = normalizeEvents([
      RAW[0],
      { id: 'late', title: 'SIT application window', start: '2026-12-05', end: '2026-12-06' },
    ])
    const marked = markWeek(week, extra)
    expect(marked.lanes).toBe(1)
    expect(marked.cells[5].segments[0]).toMatchObject({ lane: 0, starts: true, ends: false })
  })

  it('caps visible dots and reports the remainder', () => {
    expect(dotSummary([1, 2], 3)).toEqual({ shown: [1, 2], rest: 0 })
    expect(dotSummary([1, 2, 3, 4, 5], 3)).toEqual({ shown: [1, 2, 3], rest: 2 })
    expect(dotSummary([1], 0)).toEqual({ shown: [], rest: 1 })
  })

  it('describes a day for assistive tech', () => {
    expect(describeDay(eventsOnDay(events, '2026-12-02'), '2026-12-02', '2026-12-02')).toBe(
      '2 Dec 2026, today, 3 events: NUS application window (closes 4 Dec 2026); NTU application window (closes 8 Dec 2026); SMU reporting date (published)',
    )
    expect(describeDay([], '2026-12-01', '2026-12-02')).toBe('1 Dec 2026, no events')
    expect(describeDay([events[2]], '2026-12-02', null)).toBe(
      '2 Dec 2026, 1 event: SMU reporting date (published)',
    )
  })
})

describe('nextMilestone', () => {
  const events = normalizeEvents(RAW)

  it('picks the earliest event start on or after today', () => {
    expect(nextMilestone(events, '2026-12-01')).toMatchObject({ date: '2026-12-02' })
    expect(nextMilestone(events, '2026-12-02')).toMatchObject({ date: '2026-12-02' })
    expect(nextMilestone(events, '2026-12-05')).toMatchObject({ date: '2026-12-06' })
  })

  it('wraps to the earliest event when none remain and handles empty lists', () => {
    expect(nextMilestone(events, '2027-01-01')).toMatchObject({ date: '2026-11-30' })
    expect(nextMilestone(events, null)).toMatchObject({ date: '2026-11-30' })
    expect(nextMilestone([], '2026-12-01')).toBeNull()
  })
})
