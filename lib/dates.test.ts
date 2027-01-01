import { expect, it, vi } from 'vitest'

it('formats timestamps in Singapore time and leaves invalid input unchanged', async () => {
  vi.resetModules()
  const spy = vi.spyOn(Intl, 'DateTimeFormat')
  const { formatSingaporeTimestamp } = await import('./dates')
  const constructed = spy.mock.calls.length
  const samples = [
    '2027-01-14T00:30:00.000Z',
    '2027-01-13T16:00:00.000Z',
    '2026-12-31T23:59:00.000Z',
    '2027-07-01T12:00:00.000Z',
  ]
  for (const iso of samples) {
    expect(formatSingaporeTimestamp(iso)).toBe(
      new Date(iso).toLocaleString('en-SG', { timeZone: 'Asia/Singapore', dateStyle: 'medium', timeStyle: 'short' }),
    )
  }
  expect(formatSingaporeTimestamp('not-a-date')).toBe('not-a-date')
  for (let i = 0; i < 500; i++) formatSingaporeTimestamp(samples[i % samples.length])
  expect(spy).toHaveBeenCalledTimes(constructed)
  spy.mockRestore()
})
