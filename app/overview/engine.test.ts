import { expect, it } from 'vitest'
import { universities } from '../../lib/data'
import { addDaysIso } from '../../lib/dates'
import { buildWindowAxis } from '../compare/logic'
import {
  buildCalendarEvents, buildOverview, buildTimeline, buildWarnings, defaultTimelineYear, dedupeWarnings,
  getEvidence, getNsFacts, getSource, getSourceUrl, recommendForSchool, simulateOrd, type Warning,
} from './engine'

const nus = universities.find(s => s.id === 'NUS')!
const input = { status: 'Serving', today: '2027-01-10', ord: '2027-08-01' }

it('allows applications only inside the inclusive window with consistent NS dates', () => {
  const completed = (today: string, ord = '') => recommendForSchool(nus, { today, ord, status: 'Completed' })
  expect(completed('2026-12-15').state).toBe('PREPARE_FOR_NEXT_CYCLE')
  expect(completed('2026-12-16').state).toBe('APPLY_NOW')
  expect(completed('2027-02-03', '2027-02-03').state).toBe('APPLY_NOW')
  expect(completed('2027-02-04').state).toBe('WAIT_FOR_NEXT_CYCLE')

  const conditional = { ...nus, open: undefined, resultsRelease: true }
  expect(recommendForSchool(conditional, { ...input, today: '2027-02-03' })).toMatchObject({
    window: 'unknown', state: 'CONFIRM_WITH_UNIVERSITY',
  })
  expect(recommendForSchool(conditional, { ...input, today: '2027-02-04' }).state).toBe('WAIT_FOR_NEXT_CYCLE')

  const decide = (changes: Partial<typeof input>) => recommendForSchool(nus, { ...input, ...changes }).state
  expect(decide({ status: 'Awaiting', ord: '' })).toBe('CONFIRM_WITH_UNIVERSITY')
  expect(decide({ status: 'Unknown' })).toBe('INSUFFICIENT_INFORMATION')
  expect(decide({ status: 'Completed' })).toBe('INSUFFICIENT_INFORMATION')
  expect(decide({ ord: input.today })).toBe('INSUFFICIENT_INFORMATION')
  expect(decide({ ord: '' })).toBe('INSUFFICIENT_INFORMATION')
  expect(decide({ today: '2027-02-29' })).toBe('INSUFFICIENT_INFORMATION')
})

it('detects ORD conflicts even when a change in reporting timing keeps the same advice', () => {
  const before = JSON.stringify(nus)
  const sameDay = { ...input, ord: nus.report! }
  expect(recommendForSchool(nus, input).state).toBe('APPLY_AND_RESERVE')
  expect(recommendForSchool(nus, input).reasoning).toContain('Confirm whether the place is reserved')
  expect(recommendForSchool({ ...nus, report: undefined }, input).state).toBe('CONFIRM_WITH_UNIVERSITY')
  expect(recommendForSchool(nus, sameDay)).toMatchObject({
    state: 'CONFIRM_WITH_UNIVERSITY', matriculation: 'same-day',
  })
  expect(recommendForSchool(nus, sameDay).nextAction).toContain('late reporting')
  const after = recommendForSchool(nus, { ...input, ord: '2028-05-01' })
  expect(after).toMatchObject({ state: 'CONFIRM_WITH_UNIVERSITY', matriculation: 'after-report' })
  expect(after.reasoning).toContain('2027 intake')
  expect(after.reasoning).toContain('not guaranteed')
  expect(after.reasoning).toContain('reservation and reconfirmation')
  expect(after.reasoning).not.toContain('promised')
  const closed = recommendForSchool(nus, { ...input, ord: '2028-05-01', today: '2027-06-01' })
  expect(closed.state).toBe('WAIT_FOR_NEXT_CYCLE')
  expect(closed.reasoning).toContain('2027 intake')
  expect(closed.reasoning).not.toContain('promised')
  const sim = simulateOrd([nus], sameDay, '2028-05-01')
  expect(sim).toMatchObject({ changedCount: 1, conflicts: 1 })
  expect(sim.items[0]).toMatchObject({ whatIfState: 'CONFIRM_WITH_UNIVERSITY', gapToReport: -273 })
  expect(sim.items[0].whatIfNextAction).toContain('change of enrolment year')
  expect(sim.summary).toContain('1 of 1 recommendation changes')
  const same = simulateOrd([nus, { ...nus, id: 'NTU', name: 'NTU' }], input, '2027-07-01')
  expect(same.changedCount).toBe(0)
  expect(same.summary).toContain('All 2 recommendations stay the same')
  expect(simulateOrd([], input, '2028-05-01').summary).toBe('No universities selected to compare.')
  const sources = nus.sources.map(s => ({ ...s, url: 'https://notnus.edu.sg/' }))
  expect(recommendForSchool({ ...nus, sources }, { ...input, ord: '2028-05-01' }).nextAction)
    .not.toContain('change of enrolment year')
  expect(simulateOrd([nus], input, input.today).items[0].whatIfState).toBe('APPLY_NOW')
  expect(simulateOrd([nus], input, '2028-02-30').valid).toBe(false)
  expect(JSON.stringify(nus)).toBe(before)
})

it('excludes malformed windows from advice, timelines, comparisons and calendar exports', () => {
  for (const patch of [
    { open: '2027-02-04' }, { open: undefined }, { close: undefined },
    { open: '2027-02-29', resultsRelease: true }, { resultsRelease: true },
  ]) {
    const school = { ...nus, ...patch }
    const model = buildOverview([school], input)
    expect(model.top, `open=${school.open}, close=${school.close}, resultsRelease=${school.resultsRelease}`).toMatchObject({
      state: 'INSUFFICIENT_INFORMATION', window: 'unknown',
    })
    expect(model.nextDeadline).toBeNull()
    expect(model.timeline.flatMap(y => y.bars)).toEqual([])
    expect(model.events.map(e => e.start)).toEqual([nus.report, input.ord])
    expect(model.warnings.map(w => w.id)).toContain('NUS:dates')
    expect(buildWindowAxis([school])).toBeNull()
  }
})

it('escalates live deadlines and flags short windows and stale evidence at their cutoffs', () => {
  const warnings = (days: number, duration = 21, age = 180) => {
    const close = addDaysIso(input.today, days)!
    const sources = nus.sources.map((s, i) => i ? s : { ...s, checked: addDaysIso(input.today, -age)! })
    return buildWarnings([{ ...nus, sources, close, open: addDaysIso(close, 1 - duration)! }], input)
  }
  const ids = (days: number, duration?: number) => warnings(days, duration).map(w => w.id)
  expect(ids(-1)).toEqual([])
  expect(ids(0)).toEqual(['NUS:deadline-24h', 'NUS:short-window'])
  expect(ids(1, 22)).toEqual(['NUS:deadline-24h'])
  expect(ids(2)).toContain('NUS:deadline-72h')
  expect(ids(3)).toContain('NUS:deadline-72h')
  expect(ids(4)).toContain('NUS:deadline-7d')
  expect(ids(7)).toContain('NUS:deadline-7d')
  expect(ids(8, 22)).toEqual([])
  expect(warnings(8, 22, 181).find(w => w.id === 'NUS:stale')?.url).toBe(nus.sources[0].url)
})

it('flags NS and reporting conflicts and keeps the highest duplicate severity', () => {
  const find = (school: typeof nus, changes: Partial<typeof input>) =>
    buildWarnings([school], { ...input, ...changes }).find(w => w.id.startsWith('NUS:') || w.id === 'ord-missing' || w.id === 'awaiting-enlistment' || w.id === 'completed-future-ord')
  expect(find({ ...nus, report: undefined }, {})).toMatchObject({ id: 'NUS:report-unpublished', severity: 'advisory' })
  expect(find(nus, { ord: addDaysIso(nus.report!, 1)! })).toMatchObject({ id: 'NUS:ord-after-report', severity: 'important' })
  expect(find(nus, { ord: nus.report! })).toMatchObject({ id: 'NUS:ord-equal-report', severity: 'important' })
  expect(find(nus, { status: 'Completed' })).toMatchObject({ id: 'completed-future-ord', severity: 'advisory' })
  expect(buildWarnings([nus], { ...input, ord: '' }).find(w => w.id === 'ord-missing')?.severity).toBe('important')
  expect(buildWarnings([nus], { ...input, status: 'Awaiting' }).find(w => w.id === 'awaiting-enlistment')?.severity).toBe('advisory')

  const warning = (id: string, severity: Warning['severity']): Warning => ({
    id, severity, title: '', what: '', why: '', action: '', when: '',
  })
  const deduped = dedupeWarnings([
    warning('dup', 'advisory'), warning('dup', 'critical'), warning('dup', 'important'),
    warning('other', 'advisory'),
  ])
  expect(deduped.map(w => [w.id, w.severity])).toEqual([['dup', 'critical'], ['other', 'advisory']])
})

it('drops unsafe source links and out-of-range source indices', () => {
  const unsafe = {
    ...nus,
    sources: [{ ...nus.sources[0], url: 'javascript:alert(1)' }],
    windowSource: 0,
    reportSource: 0,
    facts: [{ label: 'ORD', text: 'National Service ORD', source: 0 }],
  }
  expect(getSourceUrl(unsafe, 0)).toBeUndefined()
  expect(getSource(unsafe, 2)).toBeNull()
  expect(getEvidence(unsafe)).toEqual([])
  expect(getNsFacts(unsafe)[0].url).toBeUndefined()
  const events = buildCalendarEvents([unsafe], input)
  expect(events.length).toBeGreaterThan(0)
  expect(events.every(event => event.url === undefined)).toBe(true)
})

it('opens the timeline on today, the next available year, or the nearest edge', () => {
  const timeline = buildTimeline([nus], input)
  expect(timeline.map(year => year.year)).toEqual([2026, 2027])
  expect(timeline[0].bars[0]).toMatchObject({ clippedStart: false, clippedEnd: true })
  expect(timeline[1].bars[0]).toMatchObject({ clippedStart: true, clippedEnd: false })
  expect(timeline[1].milestones.map(m => m.kind)).toEqual(['deadline', 'ord', 'report'])
  expect(defaultTimelineYear(timeline, input.today)).toBe(Number(input.today.slice(0, 4)))
  expect(defaultTimelineYear(timeline, '2025-06-01')).toBe(timeline[0].year)
  expect(defaultTimelineYear(timeline, '2029-06-01')).toBe(timeline.at(-1)!.year)
  expect(defaultTimelineYear([], input.today)).toBeNull()
})
