import { expect, it, vi } from 'vitest'
import { qualifications, schoolsFor } from '../../lib/qualifications'
import { progressSchema } from './Progress'
import { needsApplication, STATUSES } from './status'

// The schema shares a module with the tracker. Skip its render-only imports.
vi.mock('lucide-react', () => ({}))
vi.mock('date-fns', () => ({}))

it('restores reserved progress and route checklists while rejecting corrupt tasks', () => {
  const checklist = Object.fromEntries(qualifications.flatMap(q => schoolsFor(q).flatMap(s =>
    s.docs.map(d => [d.task.trim().toLowerCase().replace(/\s+/g, ' '), { done: true }]))))
  const saved = progressSchema.parse({ unis: { NUS: { status: 'Reserved' } }, checklist })
  expect(saved.checklist).toMatchObject(checklist)
  expect(saved.unis.NUS.status).toBe('Reserved')
  expect(needsApplication()).toBe(true)
  expect(STATUSES.filter(needsApplication)).toEqual(['Interested', 'Preparing', 'Application started'])

  const accepts = (record: unknown) => progressSchema.safeParse({ unis: { NUS: record } }).success
  const task = { id: 't', label: 'Call' }
  expect(accepts({ status: 'auto-admitted' })).toBe(false)
  expect(accepts({ custom: [{ ...task, due: '2027-02-29' }] })).toBe(false)
  expect(accepts({ custom: [task, { ...task, label: 'Email' }] })).toBe(false)
})
