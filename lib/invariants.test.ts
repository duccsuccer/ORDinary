import { expect, it } from 'vitest'
import { buildOverview, buildWarnings, recommendForSchool, simulateOrd, windowState } from '../app/overview/engine'
import { buildWindowAxis, feeFacts, groupTopics, windowGeometry } from '../app/compare/logic'
import { buildMonthGrid, markWeek, normalizeEvents } from '../app/month/logic'
import { needsApplication, STATUSES } from '../app/progress/status'
import { progressSchema } from '../app/progress/Progress'
import { routesA } from './routesA'
import { routesB } from './routesB'
import { universities } from './data'
import { qualifications, schoolsFor } from './qualifications'
import { addDaysIso, diffDays, isValidIsoDate } from './dates'
import { calendar, readShare, share } from './export'

const nus = universities.find(u => u.id === 'NUS')!
const input = { status: 'Serving', today: '2027-01-10', ord: '2027-08-01' }

it.each([
  { open: '2027-02-04' }, { open: undefined }, { open: '2027-02-29', resultsRelease: true },
  { resultsRelease: true },
])('excludes invalid windows across all projections %j', patch => {
  const school = { ...nus, ...patch }
  const model = buildOverview([school], input)
  expect(model.nextDeadline).toBeNull()
  expect(windowState(school, '2027-04-01')).toBe('unknown')
  expect(model.top?.state).toBe('INSUFFICIENT_INFORMATION')
  expect(model.timeline.flatMap(year => year.bars)).toEqual([])
  expect(model.timeline.flatMap(year => year.milestones.map(m => m.kind))).toEqual(['ord', 'report'])
  expect(model.events.map(e => e.start)).toEqual([nus.report, input.ord])
  expect(model.warnings.some(w => w.id === 'NUS:dates')).toBe(true)
  expect(buildWindowAxis([school])).toBeNull()
})

it('does not turn invalid or disjoint ranges into a plotted duration', () => {
  const axis = buildWindowAxis([nus])
  expect(windowGeometry(nus.close, nus.open, axis)).toBeNull()
  expect(windowGeometry('2028-01-01', '2028-01-10', axis)).toBeNull()
  expect(windowGeometry('2027-02-29', nus.close, axis)).toBeNull()
})

it('requires consistent NS dates before recommending an application', () => {
  expect(recommendForSchool(nus, { ...input, status: 'Completed' }).state).toBe('INSUFFICIENT_INFORMATION')
  expect(recommendForSchool(nus, { ...input, ord: input.today }).state).toBe('INSUFFICIENT_INFORMATION')
  expect(simulateOrd([nus], input, '2026-12-31').items[0].whatIfState).toBe('APPLY_NOW')
})

it('reports a change of timing even if the headline stays the same', () => {
  const sameDay = { ...input, ord: nus.report! }
  const sim = simulateOrd([nus], sameDay, '2027-08-03')
  expect(sim.changedCount).toBe(1)
  expect(sim.items[0].whatIfState).toBe(sim.items[0].baseState)
})

it('does not let an unrelated fresh citation hide stale evidence', () => {
  const sources = nus.sources.map((s,i) => i ? s : { ...s, checked: '2025-01-01' })
  const warning = buildWarnings([{ ...nus, sources }], input).find(w => w.id === 'NUS:stale')
  expect(warning?.url).toBe(sources[0].url)
})

it('does not ask users to prepare for an expired short window', () => {
  const warnings = buildWarnings([{ ...nus, open: '2027-02-01' }], { ...input, today: '2027-02-04' })
  expect(warnings.some(w => w.id.includes('short-window'))).toBe(false)
})

it('keeps calendar identity injective, including punctuation and non-ASCII IDs', () => {
  const events = ['a b','a-b','a/b','a~0020b','文','☀','a b'].map(id => ({ id, title: '📚'.repeat(48), start: input.today }))
  const ics = calendar(events, true)
  expect(new Set(ics.match(/^UID:.+/gm)).size).toBe(normalizeEvents(events).length)
  expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(6)
  expect(ics.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true)
})

it('keeps day arithmetic and exclusive calendar ends inside the ISO domain', () => {
  expect(addDaysIso('9999-12-31', 1)).toBeNull()
  expect(addDaysIso('1000-01-01', -1)).toBeNull()
  const lastDay = [{ id: 'a', title: 'A', start: '9999-12-31' }]
  expect(calendar(lastDay)).not.toContain('BEGIN:VEVENT')
  expect(normalizeEvents(lastDay)).toEqual([])
  expect(buildOverview([], { ...input, today: '9999-12-30', ord: '9999-12-31' }).events).toEqual([])
})

it('never creates a fragment the decoder will reject for size', () => {
  expect(() => share(['x'.repeat(2048)])).toThrow(RangeError)
  expect(() => share(Array.from({ length: 65 }, (_,i) => String(i)))).toThrow(RangeError)
})

it('rejects ambiguous custom task identities instead of updating two tasks at once', () => {
  const custom = ['first', 'second'].map(label => ({ id: 'duplicate', label }))
  expect(progressSchema.safeParse({ unis: { NUS: { custom } } }).success).toBe(false)
})

it('accepts every document key emitted by all three qualification routes', () => {
  const checklist = Object.fromEntries(qualifications.flatMap(q => schoolsFor(q).flatMap(school =>
    school.docs.map(d => [d.task.trim().toLowerCase().replace(/\s+/g, ' '), { done: true }]))))
  expect(progressSchema.parse({ checklist }).checklist).toMatchObject(checklist)
})

it('round trips every shortlist against every allowed subset in university order', () => {
  const subsets = Array.from({ length: 2 ** universities.length }, (_, mask) =>
    universities.filter((_, bit) => mask & (1 << bit)).map(s => s.id))
  for (const ids of subsets) {
    const url = share([...ids, ...ids])
    for (const allowed of subsets) expect(readShare(url, allowed)).toEqual(ids.filter(id => allowed.includes(id)))
  }
})

it('covers a full Gregorian cycle with contiguous Monday-first calendar weeks', () => {
  for (let year = 2000; year < 2400; year++) for (let month = 0; month < 12; month++) {
    const weeks = buildMonthGrid(year, month)
    const cells = weeks.flat()
    const first = new Date(Date.UTC(year, month, 1))
    const offset = (first.getUTCDay() + 6) % 7
    const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    if (weeks.some(w => w.length !== 7) || weeks.length !== Math.ceil((count + offset) / 7) ||
        cells.some((d, i) => !isValidIsoDate(d) || Date.parse(d) !== first.getTime() + (i - offset) * 86400000))
      throw Error('Invalid month ' + year + '/' + month)
  }
})

it('assigns a minimum number of non-overlapping lanes for all route calendars', () => {
  for (const q of qualifications) {
    const events = normalizeEvents(buildOverview(schoolsFor(q), input).events)
    for (const year of [2026, 2027]) for (let m = 0; m < 12; m++) for (const days of buildMonthGrid(year, m)) {
      const { cells, lanes } = markWeek(days, events)
      expect(lanes).toBe(Math.max(...cells.map(c => c.segments.length)))
      for (const c of cells) {
        expect(new Set(c.segments.map(s => s.lane)).size).toBe(c.segments.length)
        expect(c.segments.length + c.dots.length).toBe(events.filter(e => e.start <= c.date && c.date <= e.end).length)
      }
    }
  }
})

// Five ordered days realize every weak order of the five dates below, including ties.
// Also distinguish missing data from a present, impossible date.
it('checks the decision predicates for every date ordering and NS status', () => {
  const valid = ['2027-01-01','2027-01-02','2027-01-03','2027-01-04','2027-01-05']
  const invalid = '2027-02-29'
  const dates = [...valid, invalid, undefined]
  let checked = 0
  for (const open of dates) for (const close of dates) for (const resultsRelease of [true,false]) {
    const fixed = !resultsRelease && !!open && !!close && valid.includes(open) && valid.includes(close) && open <= close
    const conditional = resultsRelease && open === undefined && !!close && valid.includes(close)
    for (const today of [...valid, invalid]) {
      const expected = today === invalid || !(fixed || conditional) ? 'unknown'
        : today > close! ? 'closed' : conditional ? 'unknown' : today < open! ? 'upcoming' : 'open'
      for (const report of dates) for (const ord of [...valid, invalid, '']) {
        const school = { ...nus, open, close, resultsRelease, report }
        for (const status of ['Completed', 'Serving', 'Awaiting', 'Unknown']) {
          const rec = recommendForSchool(school, { today, ord, status })
          const apply = expected === 'open' && status === 'Completed' && (!ord || (valid.includes(ord) && ord <= today))
          const reserve = expected === 'open' && status === 'Serving' && valid.includes(ord) &&
            !!report && valid.includes(report) && today < ord && ord < report
          const serving = status === 'Serving'
          const canReport = !!ord && valid.includes(ord) && !!report && valid.includes(report) && ord < report
          const insufficient = status === 'Unknown' || today === invalid || !(fixed || conditional) ||
            (fixed && serving && !valid.includes(ord)) ||
            (expected === 'open' && ((status === 'Completed' && !apply) || (serving && ord <= today)))
          const prepare = expected === 'upcoming' && (!serving || canReport)
          const state = insufficient ? 'INSUFFICIENT_INFORMATION' : expected === 'closed' ? 'WAIT_FOR_NEXT_CYCLE'
            : prepare ? 'PREPARE_FOR_NEXT_CYCLE' : apply ? 'APPLY_NOW'
            : reserve ? 'APPLY_AND_RESERVE' : 'CONFIRM_WITH_UNIVERSITY'
          if (rec.window !== expected || rec.state !== state || !rec.reasoning || !rec.nextAction ||
              (rec.close !== null) !== (fixed || conditional))
            throw Error(JSON.stringify({ open, close, resultsRelease, today, status, ord, report, rec }))
          checked++
        }
      }
    }
  }
  expect(checked).toBe(115248)
}, 15000)

it('preserves the exact published days across all calendars, counts and source projections', () => {
  for (const q of qualifications) {
    const schools = schoolsFor(q)
    const before = JSON.stringify(schools)
    const overview = buildOverview(schools, input)
    expect(Object.values(overview.counts).reduce((n, count) => n + count, 0)).toBe(schools.length)
    expect(new Set(overview.warnings.map(w => w.id)).size).toBe(overview.warnings.length)
    expect(new Set(overview.events.map(e => e.id)).size).toBe(overview.events.length)
    for (const school of schools) {
      const bars = overview.timeline.flatMap(y => y.bars).filter(b => b.schoolId === school.id)
      const events = overview.events.filter(e => e.title.startsWith(school.id + ' application'))
      expect(events).toHaveLength(1)
      expect(events[0].start).toBe(school.open ?? school.close)
      expect(events[0].end ?? events[0].start).toBe(school.close)
      expect(events[0].url).toBe(school.sources[school.windowSource!].url)
      expect(bars.reduce((sum, b) => sum + 1 + diffDays(b.start, b.end)!, 0))
        .toBe(school.open ? diffDays(school.open, school.close!)! + 1 : 0)
      const allFacts = [...feeFacts(school), ...groupTopics(school, schools[0]).flatMap(g => g.left)]
      expect(allFacts.length).toBe(school.facts.length)
      expect(new Set(allFacts)).toEqual(new Set(school.facts))
    }
    for (const today of ['2026-11-01','2027-02-03','2027-02-04','2027-03-19','2027-03-20']) {
      const model = buildOverview(schools, { ...input, today })
      const next = schools.map(s => s.close!).filter(close => close >= today).sort()[0]
      expect(model.nextDeadline?.date).toBe(next)
      for (const s of schools) {
        const days = diffDays(today, s.close!)!
        const bands = model.warnings.filter(w => w.id.startsWith(s.id + ':deadline-'))
        expect(bands.length).toBe(Number(days >= 0 && days <= 7))
        if (bands.length) expect(bands[0].id).toMatch(days <= 1 ? /24h$/ : days <= 3 ? /72h$/ : /7d$/)
      }
    }
    simulateOrd(schools, input, '2028-05-15')
    expect(JSON.stringify(schools)).toBe(before)
  }
})

it('keeps route citations local and remaps institutional facts to the same evidence', () => {
  for (const q of ['A-Level','IB'] as const) {
    const raw = [...routesA[q], ...routesB[q]]
    expect(raw.map(s => s.id).sort()).toEqual(universities.map(s => s.id).sort())
    const joined = schoolsFor(q)
    for (const row of raw) {
      const base = universities.find(u => u.id === row.id)!
      const school = joined.find(u => u.id === row.id)!
      for (const index of [row.windowSource, ...row.docs.map(d => d.source), ...row.facts.map(f => f.source)]) {
        expect(Number.isInteger(index)).toBe(true)
        expect(row.sources[index!]).toBeDefined()
      }
      expect(school.sources.slice(0, row.sources.length)).toEqual(row.sources)
      expect(school.docs).toEqual(row.docs)
      expect(school.facts.slice(0, row.facts.length)).toEqual(row.facts)
      const inherited = school.facts.slice(row.facts.length)
      expect(inherited.map(f => [f.label, f.text, school.sources[f.source].evidence, school.sources[f.source].url]))
        .toEqual(base.facts.filter(f => /^NS\b/.test(f.label))
          .map(f => [f.label, f.text, base.sources[f.source].evidence, base.sources[f.source].url]))
      expect(school.report).toBe(base.report)
      if (base.report) expect(school.sources[school.reportSource!].url).toBe(base.sources[base.reportSource!].url)
    }
  }
  for (const school of schoolsFor('Other qualification')) {
    expect(school.open ?? school.close).toBeUndefined()
    expect(school.docs).toEqual([])
    expect(school.facts.every(f => /^NS\b/.test(f.label))).toBe(true)
  }
})

it('only shows NUS-specific instructions for the NUS domain', () => {
  const after = { ...input, ord: '2027-08-03' }
  const sources = nus.sources.map(s => ({ ...s, url: 'https://notnus.edu.sg/' }))
  expect(recommendForSchool(nus, after).nextAction).toContain('change of enrolment year')
  expect(recommendForSchool({ ...nus, sources }, after).nextAction).not.toContain('change of enrolment year')
})

it('counts only outstanding applications toward the next closing', () => {
  expect(needsApplication()).toBe(true)
  expect(STATUSES.filter(needsApplication)).toEqual(['Interested', 'Preparing', 'Application started'])
})

it('uses inclusive lengths for short windows and calendar days for stale evidence', () => {
  const hasWarning = (days: number, age: number, suffix: string) => {
    const school = { ...nus, open: input.today, close: addDaysIso(input.today, days - 1)!,
      sources: nus.sources.map(source => ({ ...source, checked: addDaysIso(input.today, -age)! })) }
    return buildWarnings([school], input).some(w => w.id === 'NUS:' + suffix)
  }
  expect(hasWarning(21, 180, 'short-window')).toBe(true)
  expect(hasWarning(22, 180, 'short-window')).toBe(false)
  expect(hasWarning(21, 180, 'stale')).toBe(false)
  expect(hasWarning(21, 181, 'stale')).toBe(true)
})
