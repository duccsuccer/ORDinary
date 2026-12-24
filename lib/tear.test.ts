import { expect, test } from 'vitest'
import { gen, property } from '@anomaly/tear/pbt'
import { propTest } from '@anomaly/tear/pbt/vitest'
import { addDaysIso, DAY_MS, formatDisplayDate, parseIsoDate, shiftMonthsIso } from './dates'
import { calendar, normalizeEvents, readShare, share } from './export'
import { formatCount } from './format'
import { buildMonthGrid, markWeek } from '../app/month/logic'
import { buildWindowAxis, windowGeometry } from '../app/compare/logic'
import { buildCalendarEvents, buildOverview, buildTimeline, buildWarnings, formatDateRange, isSafeHttpUrl, ordCountdown, recommendForSchool, simulateOrd, windowState } from '../app/overview/engine'
import type { Uni } from './types'

const isoAt = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const msOf = (date: string) => Date.parse(date + 'T00:00:00.000Z')
const MIN = Date.UTC(1000, 0, 1)
const MAX = Date.UTC(9999, 11, 31)

const validDate = gen.int({ min: MIN / DAY_MS, max: MAX / DAY_MS }).map((day) => isoAt(day * DAY_MS))
const day2027 = gen.int({ min: 0, max: 700 }).map((offset) => addDaysIso('2026-01-01', offset)!)
const minimalSchool = (patch: Partial<Uni>): Uni => ({ id: 'NUS', name: 'National University of Singapore', sources: [], facts: [], docs: [], ...patch })
const titleChars = gen.constantFrom('a', 'B', ' ', ',', ';', '\\', '\n', '\r', '😀', 'é', '0', '~', '-', '\u0001')
const titleGen = gen.array(titleChars, { minLength: 1, maxLength: 40 }).map((a) => 'X' + a.join(''))
const optionalDate = gen.oneOf(gen.constantFrom(undefined, 'bad', '2027-02-29' as const), day2027)
const inputGen = gen.record({
  status: gen.constantFrom('Serving', 'Awaiting', 'Completed', 'Unknown', ''),
  today: gen.oneOf(gen.constantFrom('bad'), day2027),
  ord: gen.oneOf(gen.constantFrom('', 'bad'), day2027),
})
const schoolGen = gen.record({ open: optionalDate, close: optionalDate, report: optionalDate, resultsRelease: gen.bool() })
  .map(minimalSchool)
const shortlistIds = ['NUS', 'NTU', 'SMU'] as const
const shortlistGen = gen.array(schoolGen, { maxLength: shortlistIds.length }).map((schools) =>
  schools.map((school, index) => ({ ...school, id: shortlistIds[index], name: shortlistIds[index] })),
)

propTest('date round-trips stay inside the ISO domain', { maxRuns: 80 }, property(validDate, gen.int({ min: -400, max: 400 }), (date, delta) => {
  const ms = parseIsoDate(date)
  expect(ms).not.toBeNull()
  const target = ms! + delta * DAY_MS
  const result = addDaysIso(date, delta)
  if (target < MIN || target > MAX) expect(result).toBeNull()
  else {
    expect(result).toBe(isoAt(target))
    expect(addDaysIso(result!, -delta)).toBe(date)
  }
}))

propTest('month shifts clamp the day and reverse cleanly when unclamped', { maxRuns: 80 }, property(validDate, gen.int({ min: -150, max: 150 }), (date, months) => {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7)) - 1
  const day = Number(date.slice(8, 10))
  const result = shiftMonthsIso(date, months)
  const total = year * 12 + month + months
  const targetYear = Math.floor(total / 12)
  if (targetYear < 1000 || targetYear > 9999) {
    expect(result).toBeNull()
    return
  }
  expect(result).not.toBeNull()
  const targetMonth = ((total % 12) + 12) % 12
  expect(Number(result!.slice(0, 4))).toBe(targetYear)
  expect(Number(result!.slice(5, 7)) - 1).toBe(targetMonth)
  const daysInMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  expect(Number(result!.slice(8, 10))).toBe(Math.min(day, daysInMonth))
  if (day <= 28) expect(shiftMonthsIso(result!, -months)).toBe(date)
}))

propTest('month grids are contiguous Monday-first weeks of valid dates', { maxRuns: 60 }, property(gen.int({ min: 1001, max: 9998 }), gen.int({ min: 0, max: 11 }), (year, month) => {
  const weeks = buildMonthGrid(year, month)
  const cells = weeks.flat()
  expect(weeks.every((week) => week.length === 7)).toBe(true)
  expect(weeks.length).toBeGreaterThanOrEqual(4)
  expect(weeks.length).toBeLessThanOrEqual(6)
  expect(parseIsoDate(cells[0])).not.toBeNull()
  expect(parseIsoDate(cells[cells.length - 1])).not.toBeNull()
  for (let i = 1; i < cells.length; i++) expect(msOf(cells[i]) - msOf(cells[i - 1])).toBe(DAY_MS)
  expect(new Date(cells[0]).getUTCDay()).toBe(1)
  expect(new Date(cells[cells.length - 1]).getUTCDay()).toBe(0)
}))

propTest('week lanes are minimal and marked consistently', { maxRuns: 80 }, property(
  gen.array(gen.record({ start: gen.int({ min: -3, max: 12 }), length: gen.int({ min: 0, max: 5 }), single: gen.bool() }), { maxLength: 8 }),
  (specs) => {
    const week = buildMonthGrid(2026, 11)[0]
    const events = normalizeEvents(specs.map((spec, i) => {
      const start = addDaysIso(week[0], spec.start)!
      return { id: 'e' + i, title: 'T' + i, start, end: spec.single ? start : addDaysIso(start, spec.length)! }
    }))
    const marked = markWeek(week, events)
    const spanning = events.filter((event) => event.end > event.start && event.start <= week[6] && event.end >= week[0])
    for (const cell of marked.cells) {
      const lanes = cell.segments.map((segment) => segment.lane)
      expect(new Set(lanes).size).toBe(lanes.length)
      expect(cell.segments.every((segment, i) => i === 0 || cell.segments[i - 1].lane <= segment.lane)).toBe(true)
      expect(cell.segments.every((segment) => segment.lane >= 0 && segment.lane < marked.lanes)).toBe(true)
      for (const segment of cell.segments) {
        expect(segment.starts).toBe(segment.event.start === cell.date)
        expect(segment.ends).toBe(segment.event.end === cell.date)
        expect(segment.event.end > segment.event.start).toBe(true)
      }
      expect(cell.events.length).toBe(cell.segments.length + cell.dots.length)
    }
    for (const event of spanning) {
      const lane = marked.cells.flatMap((cell) => cell.segments).find((segment) => segment.event.id === event.id)!.lane
      for (const date of week) {
        const segment = marked.cells.find((cell) => cell.date === date)!.segments.find((item) => item.event.id === event.id)
        if (event.start <= date && date <= event.end) expect(segment?.lane).toBe(lane)
        else expect(segment).toBeUndefined()
      }
    }
    const maxOverlap = Math.max(0, ...week.map((date) => spanning.filter((event) => event.start <= date && date <= event.end).length))
    expect(marked.lanes).toBe(maxOverlap)
  }
))

const eventGen = gen.record({
  id: gen.array(gen.constantFrom('a', 'b', ' ', '~', '😀', '/', 'é', '.', '@', '-'), { minLength: 1, maxLength: 12 }).map((a) => a.join('')),
  title: titleGen,
  start: day2027,
  length: gen.int({ min: 0, max: 10 }),
  url: gen.constantFrom(undefined, 'https://example.edu/a?x=1&y=2', 'http://example.edu', 'javascript:alert(1)', 'data:text/html,x', '  ', 'not a url'),
}).map(({ start, length, ...rest }) => ({ ...rest, start, end: addDaysIso(start, length)! }))

propTest('calendar folds lines, escapes titles and keeps unique UIDs', { maxRuns: 60 }, property(gen.array(eventGen, { minLength: 0, maxLength: 6 }), (events) => {
  const normalized = normalizeEvents(events)
  const ics = calendar(events, true)
  const physical = ics.split('\r\n')
  expect(physical.every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true)
  expect((ics.match(/^BEGIN:VEVENT/gm) ?? []).length).toBe(normalized.length)
  expect((ics.match(/^BEGIN:VALARM/gm) ?? []).length).toBe(normalized.length)
  const uids = [...ics.matchAll(/^UID:(.+)$/gm)].map((match) => match[1])
  expect(new Set(uids).size).toBe(uids.length)
  const unfolded = ics.replace(/\r\n /g, '')
  const escaped = (title: string) => title.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,')
  for (const event of normalized) {
    expect(unfolded).toContain(`SUMMARY:${escaped(event.title)}\r\n`)
    expect(unfolded).toContain(`DTSTART;VALUE=DATE:${event.start.replace(/-/g, '')}\r\n`)
    expect(unfolded).toContain(`DTEND;VALUE=DATE:${addDaysIso(event.end, 1)!.replace(/-/g, '')}\r\n`)
  }
}))

const idGen = gen.array(gen.constantFrom('N', 'T', 'U', ' ', 'é', '😀', '\n', ';', '_', '-'), { minLength: 0, maxLength: 8 }).map((a) => a.join(''))
propTest('share links round-trip trimmed unique ids', { maxRuns: 60 }, property(gen.array(idGen, { maxLength: 10 }), (ids) => {
  const url = share(ids)
  const hash = url.slice(url.indexOf('#'))
  const expected = [...new Set(ids.map((id) => id.trim()).filter((id) => id !== ''))]
  expect(readShare(hash, expected)).toEqual(expected)
  expect(readShare(hash, ids.map((id) => id.trim()))).toEqual(expected)
  expect(readShare(hash, [])).toEqual([])
  expect(readShare(url, expected)).toEqual(expected)
}))

propTest('malformed share fragments never throw', { maxRuns: 60 }, property(gen.array(gen.constantFrom('#', '=', 'a', 'A', '_', '-', '!', '😀', ' ', 'share', '0', '/'), { maxLength: 30 }).map((a) => a.join('')), (hash) => {
  const out = readShare(hash, ['NUS', 'NTU'])
  expect(out === null || (Array.isArray(out) && out.every((id) => id === 'NUS' || id === 'NTU'))).toBe(true)
}))

propTest('window geometry stays inside the axis and counts inclusive days', { maxRuns: 60 }, property(gen.array(gen.record({
  open: gen.int({ min: 0, max: 300 }).map((offset) => addDaysIso('2027-01-01', offset)!),
  length: gen.int({ min: 0, max: 200 }),
}), { minLength: 1, maxLength: 4 }), (specs) => {
  const unis = specs.map((spec, i) => minimalSchool({ id: 'U' + i, name: 'U' + i, open: spec.open, close: addDaysIso(spec.open, spec.length)! }))
  const axis = buildWindowAxis(unis)
  expect(axis).not.toBeNull()
  expect(axis!.ticks[0].left).toBe(0)
  expect(axis!.ticks[axis!.ticks.length - 1].left).toBe(100)
  for (const spec of specs) {
    const geometry = windowGeometry(spec.open, addDaysIso(spec.open, spec.length)!, axis)
    expect(geometry).not.toBeNull()
    expect(geometry!.days).toBe(spec.length + 1)
    expect(geometry!.left).toBeGreaterThanOrEqual(0)
    expect(geometry!.width).toBeGreaterThan(0)
    expect(geometry!.left + geometry!.width).toBeLessThanOrEqual(100.0000001)
  }
}))

propTest('timeline bars and markers stay clipped to their calendar year', { maxRuns: 60 }, property(day2027, day2027, day2027, day2027, (today, open, close, report) => {
  const [from, to] = open <= close ? [open, close] : [close, open]
  const school = minimalSchool({ open: from, close: to, report })
  const input = { today, ord: today, status: 'Serving' }
  const years = buildTimeline([school], input)
  expect(years.length).toBeGreaterThanOrEqual(1)
  for (let i = 1; i < years.length; i++) expect(years[i].year).toBe(years[i - 1].year + 1)
  for (const year of years) {
    expect(year.days).toBe((parseIsoDate(year.end)! - parseIsoDate(year.start)!) / DAY_MS + 1)
    for (const bar of year.bars) {
      expect(bar.left).toBeGreaterThanOrEqual(0)
      expect(bar.width).toBeGreaterThanOrEqual(0)
      expect(bar.left + bar.width).toBeLessThanOrEqual(100.0000001)
      expect(bar.start >= year.start && bar.end <= year.end).toBe(true)
      expect(bar.state).toBe(windowState(school, today))
    }
    for (const marker of year.milestones) {
      expect(marker.left).toBeGreaterThanOrEqual(0)
      expect(marker.left).toBeLessThanOrEqual(100)
      expect(marker.date >= year.start && marker.date <= year.end).toBe(true)
    }
  }
}))

propTest('recommendations agree with the visible window and timing', { maxRuns: 150 }, property(schoolGen, inputGen, (school, input) => {
  const rec = recommendForSchool(school, input)
  expect(rec.window).toBe(windowState(school, input.today))
  expect(rec.reasoning.length).toBeGreaterThan(0)
  expect(rec.nextAction.length).toBeGreaterThan(0)
  if (rec.state === 'APPLY_NOW') expect(rec.window).toBe('open')
  if (rec.state === 'APPLY_AND_RESERVE') {
    expect(rec.window).toBe('open')
    expect(rec.gapToReport).not.toBeNull()
    expect(rec.gapToReport!).toBeGreaterThan(0)
  }
  if (rec.state === 'PREPARE_FOR_NEXT_CYCLE') expect(rec.window).toBe('upcoming')
  if (rec.state === 'WAIT_FOR_NEXT_CYCLE') expect(rec.window).toBe('closed')
  if (rec.matriculation === 'before-report') expect(rec.gapToReport!).toBeGreaterThan(0)
  if (rec.matriculation === 'same-day') expect(rec.gapToReport).toBe(0)
  if (rec.matriculation === 'after-report') expect(rec.gapToReport!).toBeLessThan(0)
}))

propTest('warnings are well formed, singular and uniquely identified', { maxRuns: 120 }, property(shortlistGen, inputGen, (schools, input) => {
  const warnings = buildWarnings(schools, input)
  expect(new Set(warnings.map((warning) => warning.id)).size).toBe(warnings.length)
  for (const warning of warnings) {
    expect(warning.title.length).toBeGreaterThan(0)
    expect(warning.what.length).toBeGreaterThan(0)
    expect(warning.why.length).toBeGreaterThan(0)
    expect(warning.action.length).toBeGreaterThan(0)
    expect(warning.when.length).toBeGreaterThan(0)
    expect(['critical', 'important', 'advisory', 'info']).toContain(warning.severity)
    if (warning.url !== undefined) expect(isSafeHttpUrl(warning.url)).toBe(true)
    const dayCount = /\((\d+) days?\)/.exec(warning.title)
    if (dayCount) expect(warning.title.includes(`(${dayCount[1]} ${dayCount[1] === '1' ? 'day' : 'days'})`)).toBe(true)
  }
  const open = schools.filter((school) => windowState(school, input.today) === 'open')
  const overlap = warnings.find((warning) => warning.id === 'overlap-windows')
  expect(overlap !== undefined).toBe(open.length >= 2)
  if (overlap) expect(overlap.title).toContain(`${open.length} application windows`)
}))

propTest('overview aggregates match recommendations and exports', { maxRuns: 100 }, property(shortlistGen, inputGen, (schools, input) => {
  const model = buildOverview(schools, input)
  expect(Object.values(model.counts).reduce((a, b) => a + b, 0)).toBe(schools.length)
  expect(model.recommendations.length).toBe(schools.length)
  const expected = model.recommendations
    .map((rec, index) => ({ rec, index }))
    .filter(({ rec }) => rec.close && rec.daysToClose !== null && rec.daysToClose >= 0)
    .sort((a, b) => a.rec.daysToClose! - b.rec.daysToClose! || a.index - b.index)[0]?.rec
  expect(model.nextDeadline?.date ?? null).toBe(expected?.close ?? null)
  if (expected) expect(model.nextDeadline?.schoolId).toBe(expected.schoolId)
  if (schools.length === 0) expect(model.top).toBeNull()
  else expect(model.recommendations).toContain(model.top)
  const events = buildCalendarEvents(schools, input)
  expect(normalizeEvents(events).length).toBe(events.length)
  expect((calendar(events).match(/^BEGIN:VEVENT/gm) ?? []).length).toBe(events.length)
  const sim = simulateOrd(schools, input, input.ord)
  expect(sim.valid).toBe(input.ord !== '' && input.ord !== 'bad')
  if (sim.valid) {
    expect(sim.changedCount).toBe(sim.items.filter((item) => item.changed).length)
    expect(sim.conflicts).toBe(sim.items.filter((item) => item.gapToReport !== null && item.gapToReport <= 0).length)
  }
  expect(ordCountdown(input.status, input.ord, input.today).phase).toMatch(/^(until|today|passed|completed|awaiting|unknown)$/)
}))

propTest('date ranges show a one-day window once', { maxRuns: 40 }, property(day2027, (date) => {
  expect(formatDateRange(date, date)).toBe(formatDisplayDate(date))
}))

test.each([
  [0, 'day', '0 days'],
  [1, 'day', '1 day'],
  [2, 'day', '2 days'],
  [0, 'task', '0 tasks'],
  [1, 'task', '1 task'],
  [2, 'task', '2 tasks'],
] as const)('formats %i with the %s label', (count, noun, label) => {
  expect(formatCount(count, noun)).toBe(label)
})
