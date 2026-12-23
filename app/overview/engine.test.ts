import { describe, expect, it } from 'vitest'
import type { Uni } from '../../lib/types'
import { a } from '../../lib/a'
import { b } from '../../lib/b'
import { calendar } from '../../lib/export'
import {
  addDaysIso,
  buildCalendarEvents,
  buildOverview,
  buildTimeline,
  buildWarnings,
  defaultTimelineYear,
  dedupeWarnings,
  diffDays,
  formatDateRange,
  formatDisplayDate,
  getAllFacts,
  getEvidence,
  getNsFacts,
  getSource,
  getSourceUrl,
  isSafeHttpUrl,
  isValidIsoDate,
  parseIsoDate,
  recommendForSchool,
  shiftMonthsIso,
  simulateOrd,
  windowState,
  type OverviewInput,
  type Warning,
} from './engine'

const SOURCES: Uni['sources'] = [
  {
    title: 'Important Dates',
    url: 'https://example.edu.sg/admissions/dates',
    checked: '2026-12-23',
    evidence: 'Polytechnic window 16 December 2026 to 3 February 2027 inclusive; reporting 2 August 2027.',
  },
  {
    title: 'NS Information',
    url: 'https://example.edu.sg/admissions/ns',
    checked: '2026-12-23',
    evidence: 'Places may be reserved while serving full-time NS; returning NSmen confirm enrolment.',
  },
  {
    title: 'Unsafe link',
    url: 'javascript:alert(1)',
    checked: '2026-12-23',
    evidence: 'Must never be rendered.',
  },
]

const FACTS: Uni['facts'] = [
  { label: 'Application window', text: '16 December 2026 to 3 February 2027.', source: 0 },
  {
    label: 'NS reservation',
    text: 'Places may be reserved while serving NS; ORD on/after reporting requires reconfirmation.',
    source: 1,
  },
  { label: 'Application fee', text: 'S$10, payable by the closing date.', source: 0 },
  { label: 'Matriculation', text: 'Academic year commences in August; exact matriculation date not published.', source: 1 },
]

function nus(overrides: Partial<Uni> = {}): Uni {
  return {
    id: 'NUS',
    name: 'National University of Singapore',
    open: '2026-12-16',
    close: '2027-02-03',
    windowSource: 0,
    report: '2027-08-02',
    reportSource: 1,
    sources: SOURCES,
    facts: FACTS,
    docs: [],
    ...overrides,
  }
}

function ntu(overrides: Partial<Uni> = {}): Uni {
  return {
    id: 'NTU',
    name: 'Nanyang Technological University, Singapore',
    open: '2027-02-01',
    close: '2027-02-21',
    windowSource: 0,
    sources: SOURCES,
    facts: FACTS,
    docs: [],
    ...overrides,
  }
}

function input(overrides: Partial<OverviewInput> = {}): OverviewInput {
  return { ord: '2027-08-01', status: 'Serving', today: '2027-01-10', ...overrides }
}

describe('date arithmetic (Singapore calendar days, no system clock)', () => {
  it('validates strict ISO dates including leap years', () => {
    expect(isValidIsoDate('2028-02-29')).toBe(true)
    expect(isValidIsoDate('2027-02-29')).toBe(false)
    expect(isValidIsoDate('2027-02-30')).toBe(false)
    expect(isValidIsoDate('2027-13-01')).toBe(false)
    expect(isValidIsoDate('2027-00-10')).toBe(false)
    expect(isValidIsoDate('2027-2-3')).toBe(false)
    expect(isValidIsoDate('2027-02-03T00:00:00Z')).toBe(false)
    expect(isValidIsoDate('')).toBe(false)
    expect(isValidIsoDate(null)).toBe(false)
    expect(isValidIsoDate(20270203)).toBe(false)
    expect(parseIsoDate('2027-02-03')).toBe(Date.UTC(2027, 1, 3))
  })

  it('counts whole calendar days across year and leap-day boundaries', () => {
    expect(diffDays('2026-12-31', '2027-01-01')).toBe(1)
    expect(diffDays('2028-02-28', '2028-02-29')).toBe(1)
    expect(diffDays('2028-02-29', '2028-03-01')).toBe(1)
    expect(diffDays('2027-02-28', '2027-03-01')).toBe(1)
    expect(diffDays('2028-05-01', '2027-08-02')).toBe(-273)
    expect(diffDays('2027-01-10', '2027-01-10')).toBe(0)
    expect(diffDays('bad', '2027-01-10')).toBeNull()
  })

  it('adds days and shifts months without inventing invalid dates', () => {
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDaysIso('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysIso('bad', 1)).toBeNull()
    expect(shiftMonthsIso('2027-08-01', 6)).toBe('2028-02-01')
    expect(shiftMonthsIso('2027-08-31', 1)).toBe('2027-09-30')
    expect(shiftMonthsIso('2028-02-29', 12)).toBe('2029-02-28')
  })

  it('formats and validates links deterministically', () => {
    expect(formatDisplayDate('2027-02-03')).toBe('3 Feb 2027')
    expect(formatDisplayDate('bad')).toBe('Not published')
    expect(formatDisplayDate(null)).toBe('Not published')
    expect(formatDateRange('2026-12-16', '2027-02-03')).toBe('16 Dec 2026 – 3 Feb 2027')
    expect(formatDateRange(null, null)).toBe('Dates not published')
    expect(isSafeHttpUrl('https://example.edu.sg/a')).toBe(true)
    expect(isSafeHttpUrl('http://example.edu.sg/a')).toBe(true)
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeHttpUrl('data:text/html,hi')).toBe(false)
    expect(isSafeHttpUrl('not a url')).toBe(false)
  })
})

describe('application window boundaries (Singapore day, inclusive close)', () => {
  it('treats open and close as inclusive and invalid data as unknown', () => {
    const school = nus()
    expect(windowState(school, '2026-12-15')).toBe('upcoming')
    expect(windowState(school, '2026-12-16')).toBe('open')
    expect(windowState(school, '2027-02-03')).toBe('open')
    expect(windowState(school, '2027-02-04')).toBe('closed')
    expect(windowState(school, '2027-99-99')).toBe('unknown')
    expect(windowState(nus({ close: '2026-12-01' }), '2026-12-20')).toBe('unknown')
    expect(windowState(nus({ close: undefined }), '2026-12-20')).toBe('unknown')
  })
})

describe('recommendation states (section 12)', () => {
  it('APPLY_NOW only for completed NS with an open window', () => {
    const rec = recommendForSchool(nus(), input({ status: 'Completed', ord: '', today: '2027-01-10' }))
    expect(rec.state).toBe('APPLY_NOW')
    expect(rec.label).toBe('Apply now')
    expect(rec.reasoning).toContain('open until 3 Feb 2027')
    expect(rec.nextAction).toContain('3 Feb 2027')
  })

  it('PREPARE and WAIT for completed NS around the window', () => {
    expect(recommendForSchool(nus(), input({ status: 'Completed', today: '2026-12-01' })).state).toBe(
      'PREPARE_FOR_NEXT_CYCLE',
    )
    expect(recommendForSchool(nus(), input({ status: 'Completed', today: '2027-02-04' })).state).toBe(
      'WAIT_FOR_NEXT_CYCLE',
    )
  })

  it('APPLY_AND_RESERVE when ORD is before the published reporting date', () => {
    const rec = recommendForSchool(nus(), input({ ord: '2027-08-01', today: '2027-01-10' }))
    expect(rec.state).toBe('APPLY_AND_RESERVE')
    expect(rec.matriculation).toBe('before-report')
    expect(rec.reasoning).toContain('1 Aug 2027')
    expect(rec.reasoning).toContain('2 Aug 2027')
    expect(rec.reasoning).toContain('Confirm whether the place is reserved')
  })

  it('CONFIRM when ORD equals the reporting date (equal-day uncertainty)', () => {
    const rec = recommendForSchool(nus(), input({ ord: '2027-08-02' }))
    expect(rec.state).toBe('CONFIRM_WITH_UNIVERSITY')
    expect(rec.matriculation).toBe('same-day')
    expect(rec.reasoning).toContain('same day')
    expect(rec.nextAction).toContain('late reporting')
  })

  it('CONFIRM when ORD is one day after reporting; never promise an intake', () => {
    const rec = recommendForSchool(nus(), input({ ord: '2027-08-03' }))
    expect(rec.state).toBe('CONFIRM_WITH_UNIVERSITY')
    expect(rec.matriculation).toBe('after-report')
    expect(rec.reasoning).toContain('2027 intake')
    expect(rec.reasoning).toContain('not guaranteed')
    expect(rec.reasoning).toContain('reservation and reconfirmation')
  })

  it('handles the May 2028 ORD conflict with the 2027 intake', () => {
    const rec = recommendForSchool(nus(), input({ ord: '2028-05-01', today: '2026-12-23' }))
    expect(rec.state).toBe('CONFIRM_WITH_UNIVERSITY')
    expect(rec.matriculation).toBe('after-report')
    expect(rec.reasoning).toContain('1 May 2028')
    expect(rec.reasoning).toContain('2027 intake')
    expect(rec.reasoning).toContain('after')
    expect(rec.nextAction).toContain('reserved')
    expect(rec.nextAction).toContain('later intake')

    const closed = recommendForSchool(nus(), input({ ord: '2028-05-01', today: '2027-03-01' }))
    expect(closed.state).toBe('WAIT_FOR_NEXT_CYCLE')
    expect(closed.reasoning).toContain('2027 intake')
    expect(closed.reasoning).not.toContain('promised')
  })

  it('returns INSUFFICIENT_INFORMATION for missing ORD while Serving', () => {
    const missing = recommendForSchool(nus(), input({ ord: '' }))
    expect(missing.state).toBe('INSUFFICIENT_INFORMATION')
    expect(missing.reasoning).toContain('ORD date is missing')
    expect(missing.nextAction).toContain('ORD date')

    const invalid = recommendForSchool(nus(), input({ ord: '2028-02-30' }))
    expect(invalid.state).toBe('INSUFFICIENT_INFORMATION')
  })

  it('treats unpublished reporting dates as uncertain rather than assuming August', () => {
    const open = recommendForSchool(ntu(), input({ ord: '2027-08-01', today: '2027-02-10' }))
    expect(open.state).toBe('CONFIRM_WITH_UNIVERSITY')
    expect(open.report).toBeNull()
    expect(open.reasoning).toContain('we have no verified Nanyang Technological University, Singapore reporting date')
    expect(open.nextAction).toContain('reporting date')

    const closed = recommendForSchool(ntu(), input({ ord: '2027-08-01', today: '2027-03-01' }))
    expect(closed.state).toBe('WAIT_FOR_NEXT_CYCLE')
    expect(closed.report).toBeNull()
    expect(closed.reasoning).toContain('reporting date needs confirmation')
  })

  it('never assumes ORD while Awaiting enlistment', () => {
    const open = recommendForSchool(nus(), input({ status: 'Awaiting', ord: '', today: '2027-01-10' }))
    expect(open.state).toBe('CONFIRM_WITH_UNIVERSITY')
    expect(open.nextAction).toContain('before enlistment')

    const upcoming = recommendForSchool(nus(), input({ status: 'Awaiting', ord: '', today: '2026-12-01' }))
    expect(upcoming.state).toBe('PREPARE_FOR_NEXT_CYCLE')
    expect(upcoming.reasoning).toContain('awaiting enlistment')

    const closed = recommendForSchool(nus(), input({ status: 'Awaiting', ord: '', today: '2027-02-04' }))
    expect(closed.state).toBe('WAIT_FOR_NEXT_CYCLE')
  })

  it('handles invalid inputs without throwing', () => {
    expect(recommendForSchool(nus(), input({ today: 'not-a-date' })).state).toBe('INSUFFICIENT_INFORMATION')
    expect(recommendForSchool(nus(), input({ status: 'Unknown' })).state).toBe('INSUFFICIENT_INFORMATION')
    expect(recommendForSchool(nus({ close: undefined }), input()).state).toBe('INSUFFICIENT_INFORMATION')
    expect(recommendForSchool(nus({ open: '2027-03-01', close: '2027-02-01' }), input()).state).toBe(
      'INSUFFICIENT_INFORMATION',
    )
    expect(recommendForSchool({ ...nus(), name: '' }, input()).schoolName).toBe('NUS')
  })
})

describe('warning engine (sections 14 and 23)', () => {
  it('escalates deadline urgency by inclusive days remaining', () => {
    const at = (today: string) => buildWarnings([nus()], input({ status: 'Completed', today }))
    expect(at('2027-02-03').find((w) => w.id === 'NUS:deadline-24h')?.severity).toBe('critical')
    expect(at('2027-02-02').find((w) => w.id === 'NUS:deadline-24h')?.severity).toBe('critical')
    expect(at('2027-01-31').find((w) => w.id === 'NUS:deadline-72h')?.severity).toBe('important')
    expect(at('2027-01-27').find((w) => w.id === 'NUS:deadline-7d')?.severity).toBe('important')
    expect(at('2027-01-26').some((w) => w.id.startsWith('NUS:deadline'))).toBe(false)
    expect(at('2027-02-04').some((w) => w.id.startsWith('NUS:deadline'))).toBe(false)
  })

  it('warns for short windows, missing reporting dates and May 2028 conflicts', () => {
    const shortWarnings = buildWarnings([ntu()], input({ status: 'Completed', today: '2026-12-23' }))
    expect(shortWarnings.find((w) => w.id === 'NTU:short-window')).toBeDefined()

    const reportWarnings = buildWarnings([ntu()], input({ ord: '2027-08-01', today: '2027-01-10' }))
    expect(reportWarnings.find((w) => w.id === 'NTU:report-unpublished')?.severity).toBe('advisory')

    const may2028 = buildWarnings([nus()], input({ ord: '2028-05-01', today: '2026-12-23' }))
    const conflict = may2028.find((w) => w.id === 'NUS:ord-after-report')
    expect(conflict).toBeDefined()
    expect(conflict?.what).toContain('1 May 2028')
    expect(conflict?.why).toContain('May 2028')
    expect(conflict?.why).toContain('2027 intake')
    expect(conflict?.url).toBe('https://example.edu.sg/admissions/ns')
  })

  it('warns on equal reporting day, missing ORD and passed ORD still Serving', () => {
    const equal = buildWarnings([nus()], input({ ord: '2027-08-02', today: '2027-01-10' }))
    expect(equal.find((w) => w.id === 'NUS:ord-equal-report')?.severity).toBe('important')

    const missing = buildWarnings([nus()], input({ ord: '' }))
    expect(missing.find((w) => w.id === 'ord-missing')?.severity).toBe('important')

    const passed = buildWarnings([nus()], input({ ord: '2026-12-01', today: '2027-01-10' }))
    expect(passed.find((w) => w.id === 'ord-passed-serving')).toBeDefined()
  })

  it('warns on awaiting enlistment, stale sources and overlapping open windows', () => {
    const awaiting = buildWarnings([nus()], input({ status: 'Awaiting', ord: '', today: '2027-01-10' }))
    expect(awaiting.find((w) => w.id === 'awaiting-enlistment')?.severity).toBe('advisory')
    expect(awaiting.some((w) => w.id === 'ord-missing')).toBe(false)

    const staleSchool = nus({
      sources: [{ ...SOURCES[0], checked: '2025-01-01' }],
      windowSource: 0,
      reportSource: undefined,
    })
    const stale = buildWarnings([staleSchool], input({ status: 'Completed', today: '2026-12-23' }))
    expect(stale.find((w) => w.id === 'NUS:stale')).toBeDefined()

    const overlap = buildWarnings([nus(), ntu()], input({ ord: '2027-08-01', today: '2027-02-02' }))
    expect(overlap.find((w) => w.id === 'overlap-windows')?.title).toContain('2 application windows overlap')
    expect(buildWarnings([nus()], input({ today: '2027-01-10' })).some((w) => w.id === 'overlap-windows')).toBe(false)
  })

  it('includes missing date, invalid today and completed/future ORD inconsistencies', () => {
    const missing = buildWarnings([nus({ close: undefined })], input({ today: '2026-12-23', status: 'Completed' }))
    expect(missing.find((w) => w.id === 'NUS:dates')?.severity).toBe('important')

    const invalidToday = buildWarnings([nus()], input({ today: '2027-02-30' }))
    expect(invalidToday.find((w) => w.id === 'today-invalid')?.severity).toBe('important')

    const mismatch = buildWarnings([nus()], input({ status: 'Completed', ord: '2028-01-01', today: '2027-01-10' }))
    expect(mismatch.find((w) => w.id === 'completed-future-ord')).toBeDefined()
  })

  it('deduplicates by id keeping highest severity and sorts by priority', () => {
    const base: Warning = {
      id: 'x',
      severity: 'advisory',
      title: 't',
      what: 'w',
      why: 'y',
      action: 'a',
      when: 'when',
    }
    const critical: Warning = { ...base, id: 'c', severity: 'critical', title: 'critical' }
    const important: Warning = { ...base, id: 'i', severity: 'important', title: 'important' }
    const deduped = dedupeWarnings([base, critical, { ...base, severity: 'important', title: 'upgraded' }, important, base])
    expect(deduped.map((w) => w.id)).toEqual(['c', 'x', 'i'])
    expect(deduped.find((w) => w.id === 'x')?.severity).toBe('important')
    expect(dedupeWarnings([{ ...base, id: 'bad', severity: 'nonsense' as Warning['severity'] }])).toEqual([])
  })

  it('keeps unknown or malformed records calm and safe', () => {
    const warnings = buildWarnings([], input({ ord: '', status: 'Unknown', today: '2027-01-10' }))
    expect(warnings).toEqual([])
    expect(buildWarnings(null as unknown as Uni[], input())).toEqual([])
  })
})

describe('evidence, NS facts and source safety', () => {
  it('links NS facts to bounded, safe official sources', () => {
    const school = nus()
    const facts = getNsFacts(school)
    expect(facts.map((f) => f.label)).toEqual(['NS reservation', 'Matriculation'])
    expect(facts[0].url).toBe('https://example.edu.sg/admissions/ns')
    expect(facts[0].text).toContain('reserved while serving NS')
    expect(facts[0].source).toBe(1)

    const all = getAllFacts(school)
    expect(all).toHaveLength(4)
    expect(all[0].label).toBe('Application window')
    expect(all[0].url).toBe('https://example.edu.sg/admissions/dates')
  })

  it('drops unsafe links and out-of-range source indices', () => {
    const school = nus()
    expect(getSource(school, 2)?.title).toBe('Unsafe link')
    expect(getSourceUrl(school, 2)).toBeUndefined()
    expect(getSourceUrl(school, 99)).toBeUndefined()
    expect(getSourceUrl(school, -1)).toBeUndefined()
    expect(getSourceUrl(school, 1.5)).toBeUndefined()
    expect(getSource(school, '0' as unknown as number)).toBeNull()
    const evidence = getEvidence(school)
    expect(evidence).toHaveLength(2)
    expect(evidence.every((source) => source.url.startsWith('https://'))).toBe(true)
    expect(evidence[0].checked).toBe('23 Dec 2026')
    const badFacts = getNsFacts(nus({ facts: [{ label: 'NS', text: 'x', source: 99 }] }))
    expect(badFacts[0].url).toBeUndefined()
  })

  it('prefers a safe window source and never emits an unsafe URL', () => {
    const school = nus({ windowSource: 2, reportSource: 2 })
    const rec = recommendForSchool(school, input({ today: '2027-01-10', ord: '2027-08-01' }))
    expect(rec.state).toBe('APPLY_AND_RESERVE')
    const events = buildCalendarEvents([school], input())
    expect(events.every((event) => event.url === undefined || isSafeHttpUrl(event.url))).toBe(true)
    expect(JSON.stringify(events)).not.toContain('javascript:')
    const fallback = buildCalendarEvents([school], input())
    expect(fallback[0].url).toBe('https://example.edu.sg/admissions/dates')
    const noSafe = nus({ sources: [SOURCES[2]], windowSource: 0, reportSource: 0 })
    expect(buildCalendarEvents([noSafe], input())[0].url).toBeUndefined()
  })
})

describe('multi-year timeline (section 11)', () => {
  it('clips application windows by calendar year with year-relative positions', () => {
    const years = buildTimeline([nus()], input({ ord: '2027-08-01', today: '2026-12-23' }))
    expect(years.map((year) => year.year)).toEqual([2026, 2027])
    const y2026 = years[0]
    const y2027 = years[1]
    expect(y2026.bars).toHaveLength(1)
    expect(y2026.bars[0]).toMatchObject({
      schoolId: 'NUS',
      start: '2026-12-16',
      end: '2026-12-31',
      clippedStart: false,
      clippedEnd: true,
    })
    expect(y2026.bars[0].left).toBeGreaterThan(90)
    expect(y2026.bars[0].width).toBeGreaterThan(0)
    expect(y2026.todayLeft).toBeGreaterThan(95)
    expect(y2026.milestones.filter((m) => m.kind === 'deadline')).toHaveLength(0)

    expect(y2027.bars[0]).toMatchObject({
      schoolId: 'NUS',
      start: '2027-01-01',
      end: '2027-02-03',
      clippedStart: true,
      clippedEnd: false,
    })
    expect(y2027.bars[0].left).toBe(0)
    expect(y2027.todayLeft).toBeNull()
    expect(y2027.milestones.map((m) => m.kind)).toEqual(['deadline', 'ord', 'report'])
    expect(y2027.milestones[0].date).toBe('2027-02-03')
    expect(y2027.milestones[2].date).toBe('2027-08-02')
    expect(y2027.milestones[1].date).toBe('2027-08-01')
    expect(y2027.milestones[1].daysFromToday).toBe(221)
    for (const year of years) {
      for (const bar of year.bars) {
        expect(bar.left).toBeGreaterThanOrEqual(0)
        expect(bar.left + bar.width).toBeLessThanOrEqual(100)
      }
    }
  })

  it('extends chronologically through a May 2028 ORD and handles dynamic school lists', () => {
    const schools = [nus(), ntu(), { ...nus({ id: 'SUTD', name: 'SUTD', open: '2027-01-04', close: '2027-03-05' }) }]
    const years = buildTimeline(schools, input({ ord: '2028-05-01', today: '2026-12-23' }))
    expect(years.map((year) => year.year)).toEqual([2026, 2027, 2028])
    expect(years[0].bars.map((bar) => bar.schoolId).sort()).toEqual(['NUS'])
    expect(years[1].bars.map((bar) => bar.schoolId).sort()).toEqual(['NTU', 'NUS', 'SUTD'])
    expect(years[2].bars).toEqual([])
    expect(years[2].milestones).toHaveLength(1)
    expect(years[2].milestones[0]).toMatchObject({ kind: 'ord', date: '2028-05-01', label: 'ORD (National Service)' })
    expect(years[1].bars.find((bar) => bar.schoolId === 'NTU')?.start).toBe('2027-02-01')
  })

  it('handles missing dates and selects sensible default years', () => {
    const years = buildTimeline([nus()], input({ today: '2026-12-23' }))
    expect(defaultTimelineYear(years, '2026-12-23')).toBe(2026)
    expect(defaultTimelineYear(years, '2025-06-01')).toBe(2026)
    expect(defaultTimelineYear(years, '2029-06-01')).toBe(2027)
    expect(defaultTimelineYear([], '2027-01-01')).toBeNull()
    expect(buildTimeline([], input({ ord: '', today: 'bad' }))).toEqual([])
    expect(buildTimeline([nus({ open: undefined, close: undefined, report: undefined })], input({ ord: '', today: 'bad' }))).toEqual([])
  })
})

describe('calendar export (sections 20 and 23)', () => {
  it('builds published events only, including multi-day windows, reporting and ORD', () => {
    const events = buildCalendarEvents([nus(), ntu()], input({ ord: '2028-05-01' }))
    expect(events.map((event) => event.title)).toEqual([
      'NUS application window (closes 3 Feb 2027)',
      'NUS reporting date (published)',
      'NTU application window (closes 21 Feb 2027)',
      'ORD (National Service)',
    ])
    expect(events[0]).toMatchObject({ start: '2026-12-16', end: '2027-02-03' })
    expect(events[1]).toMatchObject({ start: '2027-08-02', end: '2027-08-02' })
    expect(events[3]).toMatchObject({ start: '2028-05-01', end: '2028-05-01' })
    expect(new Set(events.map((event) => event.id)).size).toBe(events.length)
    expect(buildCalendarEvents([], input({ ord: '' }))).toEqual([])
  })

  it('produces RFC 5545 all-day ICS with inclusive end mapping and stable event IDs', () => {
    const events = buildCalendarEvents([nus()], input({ ord: '2027-08-01' }))
    const ics = calendar(events, true)
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('X-WR-TIMEZONE:Asia/Singapore')
    expect(ics).toContain('UID:nus-application-window-2026-12-16@ordinary')
    // Inclusive 3 Feb close becomes exclusive DTEND 4 Feb.
    expect(ics).toContain('DTSTART;VALUE=DATE:20261216')
    expect(ics).toContain('DTEND;VALUE=DATE:20270204')
    expect(ics).toContain('SUMMARY:NUS application window (closes 3 Feb 2027)')
    expect(ics).toContain('DTSTART;VALUE=DATE:20270802')
    expect(ics).toContain('UID:ord-national-service@ordinary')
    expect(ics).toContain('BEGIN:VALARM')
    expect(ics).toContain('TRIGGER:-P1D')
    expect(ics).not.toContain('Unsafe link')
    expect(ics).toContain('END:VCALENDAR')
    expect(calendar(events)).not.toContain('BEGIN:VALARM')
  })

  it('skips invalid or reversed schools and unsafe URLs in exports', () => {
    const bad = nus({ open: '2027-03-01', close: '2027-02-01', report: '2027-02-30' })
    expect(buildCalendarEvents([bad], input({ ord: 'bad' }))).toEqual([])
  })
})

describe('what-if ORD simulator (section 13)', () => {
  it('compares baseline and hypothetical scenarios deterministically', () => {
    const sim = simulateOrd([nus()], input({ ord: '2027-08-01', today: '2027-01-10' }), '2028-05-01')
    expect(sim.valid).toBe(true)
    expect(sim.changedCount).toBe(1)
    expect(sim.conflicts).toBe(1)
    expect(sim.items[0]).toMatchObject({
      schoolId: 'NUS',
      baseState: 'APPLY_AND_RESERVE',
      whatIfState: 'CONFIRM_WITH_UNIVERSITY',
      changed: true,
      gapToReport: -273,
    })
    expect(sim.items[0].whatIfReasoning).toContain('2028')
    expect(sim.summary).toContain('1 of 1 recommendation changes')
  })

  it('reports unchanged plans and unpublished reporting dates honestly', () => {
    const same = simulateOrd([nus()], input({ ord: '2027-08-01', today: '2027-01-10' }), '2027-07-01')
    expect(same.changedCount).toBe(0)
    expect(same.conflicts).toBe(0)
    expect(same.items[0].gapToReport).toBe(32)
    expect(same.summary).toBe('The recommendation stays the same with ORD on 1 Jul 2027.')

    const uncertain = simulateOrd([ntu()], input({ ord: '2027-08-01', today: '2027-02-10' }), '2028-05-01')
    expect(uncertain.items[0].gapToReport).toBeNull()
    expect(uncertain.items[0].whatIfState).toBe('CONFIRM_WITH_UNIVERSITY')
    expect(uncertain.items[0].whatIfReasoning).toContain('reporting date')
  })

  it('validates the hypothetical date and evaluates as serving status', () => {
    const invalid = simulateOrd([nus()], input(), '2028-02-30')
    expect(invalid.valid).toBe(false)
    expect(invalid.items).toEqual([])
    expect(invalid.summary).toContain('valid ORD date')

    const fromCompleted = simulateOrd(
      [nus(), ntu()],
      input({ status: 'Completed', ord: '', today: '2027-02-02' }),
      '2028-05-01',
    )
    expect(fromCompleted.items).toHaveLength(2)
    expect(fromCompleted.items.every((item) => item.whatIfState === 'CONFIRM_WITH_UNIVERSITY')).toBe(true)
    expect(fromCompleted.summary).toBe('2 of 2 recommendations change with ORD on 1 May 2028.')
    expect(simulateOrd([], input(), '2028-05-01').summary).toBe('No universities selected to compare.')
  })
})

describe('overview aggregation', () => {
  it('ranks the most important action and next deadline', () => {
    const overview = buildOverview(
      [nus(), ntu()],
      input({ ord: '2027-08-01', today: '2027-01-10' }),
    )
    expect(overview.recommendations.map((rec) => rec.state)).toEqual([
      'APPLY_AND_RESERVE',
      'CONFIRM_WITH_UNIVERSITY',
    ])
    expect(overview.top?.schoolId).toBe('NUS')
    expect(overview.nextDeadline).toEqual({
      schoolId: 'NUS',
      schoolName: 'National University of Singapore',
      date: '2027-02-03',
      days: 24,
    })
    expect(overview.counts.APPLY_AND_RESERVE).toBe(1)
    expect(overview.counts.CONFIRM_WITH_UNIVERSITY).toBe(1)
    expect(overview.counts.APPLY_NOW).toBe(0)
    expect(overview.daysToOrd).toBe(203)
    expect(overview.ordCountdown.label).toBe('203 days until ORD')

    const both = buildOverview(
      [
        nus(),
        { ...nus({ id: 'NTU', name: 'NTU', open: '2026-12-01', close: '2027-01-05', report: '2027-08-15' }) },
      ],
      input({ ord: '2027-07-01', today: '2026-12-23' }),
    )
    expect(both.top?.schoolId).toBe('NTU')
    expect(both.nextDeadline?.date).toBe('2027-01-05')
  })

  it('describes ORD countdown phases without inventing a date', () => {
    expect(buildOverview([nus()], input({ status: 'Completed', ord: '', today: '2027-01-10' })).ordCountdown).toMatchObject({
      label: 'NS completed',
      phase: 'completed',
    })
    expect(buildOverview([nus()], input({ status: 'Awaiting', ord: '', today: '2027-01-10' })).ordCountdown).toMatchObject({
      label: 'Awaiting enlistment',
      phase: 'awaiting',
    })
    expect(buildOverview([nus()], input({ status: 'Serving', ord: '2027-01-10', today: '2027-01-10' })).ordCountdown).toMatchObject({
      label: 'ORD is today',
      phase: 'today',
    })
    expect(buildOverview([nus()], input({ status: 'Serving', ord: '2027-01-09', today: '2027-01-10' })).ordCountdown).toMatchObject({
      label: 'ORD passed 1 day ago',
      phase: 'passed',
    })
    expect(buildOverview([nus()], input({ status: 'Serving', ord: '', today: '2027-01-10' })).ordCountdown).toMatchObject({
      label: 'ORD date missing',
      phase: 'unknown',
    })
  })

  it('handles empty lists, invalid dates and deterministic repeats', () => {
    const empty = buildOverview([], input({ ord: '', today: 'bad', status: 'Unknown' }))
    expect(empty.recommendations).toEqual([])
    expect(empty.top).toBeNull()
    expect(empty.nextDeadline).toBeNull()
    expect(empty.events).toEqual([])
    expect(empty.timeline).toEqual([])
    expect(empty.todayValid).toBe(false)
    expect(empty.ordCountdown.label).toBe('NS status not recognised')

    const first = buildOverview([nus(), ntu()], input({ ord: '2028-05-01', today: '2026-12-23' }))
    const second = buildOverview([nus(), ntu()], input({ ord: '2028-05-01', today: '2026-12-23' }))
    expect(second).toEqual(first)
  })

  it('covers all six real universities with evidence, facts and safe links', () => {
    const all = [...a, ...b]
    expect(new Set(all.map((school) => school.id)).size).toBe(6)

    const overview = buildOverview(all, input({ ord: '2028-05-01', status: 'Serving', today: '2026-12-23' }))
    expect(overview.recommendations).toHaveLength(6)
    for (const rec of overview.recommendations) {
      expect(rec.reasoning.length).toBeGreaterThan(20)
      expect(rec.nextAction.length).toBeGreaterThan(10)
      const school = all.find((entry) => entry.id === rec.schoolId)!
      const evidence = getEvidence(school)
      expect(evidence.length).toBeGreaterThan(0)
      expect(evidence.every((source) => isSafeHttpUrl(source.url) && source.checked !== '')).toBe(true)
      expect(getNsFacts(school).length).toBeGreaterThan(0)
    }
    expect(overview.timeline.map((year) => year.year)).toEqual([2026, 2027, 2028])
    expect(overview.events.length).toBeGreaterThanOrEqual(7)
    expect(overview.warnings.some((warning) => warning.id === 'NUS:ord-after-report')).toBe(true)
    expect(overview.warnings.some((warning) => warning.id === 'SUTD:ord-after-report')).toBe(true)
    expect(overview.warnings.some((warning) => warning.id === 'NUS:report-unpublished')).toBe(false)
    expect(calendar(overview.events, false)).toContain('BEGIN:VCALENDAR')
    expect(overview.top?.state).toBe('CONFIRM_WITH_UNIVERSITY')
  })
})
