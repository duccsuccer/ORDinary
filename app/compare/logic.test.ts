import { expect, it } from 'vitest'
import { universities } from '../../lib/data'
import { buildWindowAxis, windowGeometry } from './logic'

it('plots the final day of a leap month and excludes invalid or disjoint ranges', () => {
  const axis = buildWindowAxis([{ ...universities[0], open: '2028-02-01', close: '2028-02-29' }])
  const last = windowGeometry('2028-02-29', '2028-02-29', axis)!
  expect(last.days).toBe(1)
  expect(last.width).toBeCloseTo(100 / 29)
  expect(last.left + last.width).toBeCloseTo(100)
  expect(windowGeometry('2028-02-29', '2028-02-01', axis)).toBeNull()
  expect(windowGeometry('2028-01-01', '2028-01-10', axis)).toBeNull()
  expect(windowGeometry('2028-02-00', '2028-02-12', axis)).toBeNull()
  expect(windowGeometry(undefined, undefined, axis)).toBeNull()
})
