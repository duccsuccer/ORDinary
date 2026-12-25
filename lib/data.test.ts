import { expect, it } from 'vitest'
import { feeFacts, groupTopics } from '../app/compare/logic'
import { buildOverview } from '../app/overview/engine'
import { universities } from './data'
import { diffDays, isValidIsoDate } from './dates'
import { programmes } from './programmes'
import { qualifications, schoolsFor, type Route } from './qualifications'
import { routesA } from './routesA'
import { routesB } from './routesB'
import type { Uni } from './types'

const domains: Record<string, string> = {
  NUS: 'nus.edu.sg', NTU: 'ntu.edu.sg', SMU: 'smu.edu.sg',
  SIT: 'singaporetech.edu.sg', SUSS: 'suss.edu.sg', SUTD: 'sutd.edu.sg',
}
const ids = Object.keys(domains).sort()

function routeRows(route: Route) {
  return route === 'Polytechnic Diploma' ? universities : [...routesA[route], ...routesB[route]]
}

function checkLink(id: string, link: string) {
  const url = new URL(link)
  expect(url.protocol, link).toBe('https:')
  expect(('.' + url.hostname).endsWith('.' + domains[id]), link).toBe(true)
}

function nsFacts(school: Uni) {
  return school.facts.filter(f => /^NS\b/.test(f.label))
    .map(f => [f.label, f.text, school.sources[f.source].url, school.sources[f.source].evidence])
}

it('validates AY2027/28 dates, citations and programme links against each institution', () => {
  const now = Date.now()
  function checkReviewDate(checked: string, url: string) {
    expect(isValidIsoDate(checked), url).toBe(true)
    const age = now - Date.parse(checked + 'T00:00:00+08:00')
    expect(age, url).toBeGreaterThanOrEqual(0)
    expect(age, url).toBeLessThan(120 * 86400000)
  }
  for (const route of qualifications) {
    // Check raw indices before the policy join can mask missing rows or citations.
    const rows = routeRows(route)
    expect(rows.map(s => s.id).sort(), route).toEqual(ids)
    const conditional = rows.filter(s => s.resultsRelease).map(s => s.id).sort()
    expect(conditional, route).toEqual(route === 'A-Level' ? ['NTU', 'SUTD'] : [])
    for (const s of rows) {
      const label = route + ' ' + s.id
      expect(s.name, label).toBeTruthy()
      expect(s.docs.length, label).toBeGreaterThan(0)
      expect(Boolean(s.resultsRelease), label).toBe(s.open === undefined)
      expect(isValidIsoDate(s.close), label).toBe(true)
      expect(s.close, label).toMatch(/^2027-/)
      if (s.open !== undefined) expect(isValidIsoDate(s.open) && s.open <= s.close!, label).toBe(true)
      expect(s.reportSource === undefined, label).toBe(s.report === undefined)
      if (s.report !== undefined) {
        expect(isValidIsoDate(s.report) && s.report > s.close!, label).toBe(true)
        expect(s.sources[s.reportSource!], label).toBeDefined()
      }
      for (const index of [s.windowSource, ...s.docs.map(d => d.source), ...s.facts.map(f => f.source)]) {
        expect(s.sources[index!], label + ' source ' + index).toBeDefined()
      }
      for (const source of s.sources) {
        checkLink(s.id, source.url)
        expect(source.title && source.evidence, label).toBeTruthy()
        checkReviewDate(source.checked, source.url)
      }
    }
  }
  expect(programmes.map(p => p.id).sort()).toEqual(ids)
  for (const p of programmes) {
    checkLink(p.id, p.url)
    checkLink(p.id, p.fundingUrl)
    checkReviewDate(p.checked, p.url)
  }
})

it('preserves published dates and institutional evidence across plans and comparisons', () => {
  const input = { today: '2027-01-10', ord: '2027-08-01', status: 'Serving' }
  for (const route of qualifications) {
    const schools = schoolsFor(route)
    const raw = routeRows(route)
    const before = JSON.stringify(schools)
    const model = buildOverview(schools, input)
    expect(schools.map(s => s.id).sort(), route).toEqual(ids)
    expect(model.nextDeadline?.date, route).toBe(schools.map(s => s.close!).sort()[0])
    expect(new Set(model.events.map(e => e.id)).size).toBe(model.events.length)
    for (const s of schools) {
      const label = route + ' ' + s.id
      const base = universities.find(u => u.id === s.id)!
      if (route !== 'Polytechnic Diploma') {
        const row = raw.find(r => r.id === s.id)!
        expect(s.docs, label).toEqual(row.docs)
        expect(s.sources.slice(0, row.sources.length), label).toEqual(row.sources)
        expect(s.facts.slice(0, row.facts.length), label).toEqual(row.facts)
        expect(nsFacts(s), label).toEqual(nsFacts(base))
        expect(s.report, label).toBe(base.report)
        if (base.report) expect(s.sources[s.reportSource!].url, label).toBe(base.sources[base.reportSource!].url)
      } else {
        expect(nsFacts(s).length, label).toBeGreaterThan(0)
      }
      const visible = [...feeFacts(s), ...groupTopics(s, schools[0]).flatMap(g => g.left)]
      expect(visible, label).toHaveLength(s.facts.length)
      expect(new Set(visible), label).toEqual(new Set(s.facts))

      const events = model.events.filter(e => e.title.startsWith(s.id + ' application'))
      expect(events, label).toHaveLength(1)
      expect(events[0].start, label).toBe(s.open ?? s.close)
      expect(events[0].end ?? events[0].start, label).toBe(s.close)
      expect(events[0].url, label).toBe(s.sources[s.windowSource!].url)
      const bars = model.timeline.flatMap(y => y.bars).filter(b => b.schoolId === s.id)
      const days = bars.reduce((sum, b) => sum + 1 + diffDays(b.start, b.end)!, 0)
      expect(days, label).toBe(s.open ? diffDays(s.open, s.close!)! + 1 : 0)
    }
    expect(JSON.stringify(schools), route).toBe(before)
  }
  for (const s of schoolsFor('Other qualification')) {
    expect(s.open ?? s.close).toBeUndefined()
    expect(s.docs).toEqual([])
    expect(s.facts.every(f => /^NS\b/.test(f.label))).toBe(true)
  }
})
