import { expect, it } from 'vitest'
import { universities } from '../../lib/data'
import { addDaysIso } from '../../lib/dates'
import { buildWindowAxis } from '../compare/logic'
import { buildOverview, buildWarnings, recommendForSchool, simulateOrd } from './engine'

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
  const sameDay = { ...input, ord: nus.report! }
  expect(recommendForSchool(nus, input).state).toBe('APPLY_AND_RESERVE')
  expect(recommendForSchool({ ...nus, report: undefined }, input).state).toBe('CONFIRM_WITH_UNIVERSITY')
  expect(recommendForSchool(nus, sameDay)).toMatchObject({
    state: 'CONFIRM_WITH_UNIVERSITY', matriculation: 'same-day',
  })
  const sim = simulateOrd([nus], sameDay, '2028-05-01')
  expect(sim).toMatchObject({ changedCount: 1, conflicts: 1 })
  expect(sim.items[0]).toMatchObject({ whatIfState: 'CONFIRM_WITH_UNIVERSITY', gapToReport: -273 })
  expect(sim.items[0].whatIfNextAction).toContain('change of enrolment year')
  const sources = nus.sources.map(s => ({ ...s, url: 'https://notnus.edu.sg/' }))
  expect(recommendForSchool({ ...nus, sources }, { ...input, ord: '2028-05-01' }).nextAction)
    .not.toContain('change of enrolment year')
  expect(simulateOrd([nus], input, input.today).items[0].whatIfState).toBe('APPLY_NOW')
  expect(simulateOrd([nus], input, '2028-02-30').valid).toBe(false)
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
