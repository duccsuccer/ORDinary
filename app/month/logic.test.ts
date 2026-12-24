import { expect, it } from 'vitest'
import { buildMonthGrid, describeDay, dotSummary, filterEvents, formatDayLabel, formatRange, markWeek, nextMilestone, normalizeEvents } from './logic'

it('keeps overlapping windows in separate lanes through their last day and reuses freed lanes', () => {
  const events = normalizeEvents([
    { id: 'a', title: 'NUS application window', start: '2026-11-30', end: '2026-12-02' },
    { id: 'b', title: 'NTU application window', start: '2026-12-02', end: '2026-12-08' },
    { id: 'c', title: 'SMU reporting date', start: '2026-12-02' },
    { id: 'd', title: 'SIT application window', start: '2026-12-03', end: '2026-12-04' },
  ])
  const weeks = buildMonthGrid(2026, 11)
  expect(weeks[0][0]).toBe('2026-11-30')
  expect(weeks.at(-1)?.at(-1)).toBe('2027-01-03')
  const { cells, lanes } = markWeek(weeks[0], events)
  expect(lanes).toBe(2)
  expect(cells[2].segments.map(s => [s.event.id, s.lane, s.ends])).toEqual([['a', 0, true], ['b', 1, false]])
  expect(cells[2].dots).toEqual([events[2]])
  expect(describeDay(cells[2].events, cells[2].date, cells[2].date)).toContain('today, 3 events')
  expect(cells[3].segments[0]).toMatchObject({ event: events[3], lane: 0, starts: true })
  expect(cells[6].segments[0]).toMatchObject({ event: events[1], ends: false })
  expect(filterEvents(events, 'SMU', 'window')).toEqual([])
  expect(nextMilestone(events, '2026-12-01')?.date).toBe('2026-12-02')
  expect(nextMilestone(events, '2027-01-01')?.date).toBe('2026-11-30')
  expect(dotSummary([1, 2, 3, 4, 5], 3)).toEqual({ shown: [1, 2, 3], rest: 2 })
  expect(formatRange('2026-12-02', '2026-12-02')).toBe(formatDayLabel('2026-12-02'))
})
