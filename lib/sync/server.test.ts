import { afterEach, expect, it, vi } from 'vitest'
import { GET as status } from '../../app/api/sync/status/route'
import { POST as pull } from '../../app/api/sync/pull/route'
import { POST as push } from '../../app/api/sync/push/route'
import { POST as remove } from '../../app/api/sync/delete/route'
import { MAX_SYNC_BYTES, SCHEMA_VERSION } from './protocol'

const savedEnv = { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY }
afterEach(() => {
  vi.restoreAllMocks()
  for (const [key, value] of [['SUPABASE_URL', savedEnv.url], ['SUPABASE_SERVICE_ROLE_KEY', savedEnv.key]] as const) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

function enable() {
  process.env.SUPABASE_URL = 'https://sync.example.test/'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-test-key'
}

const id = 'a'.repeat(64)
const b64 = (bytes: number, fill = 1) => Buffer.alloc(bytes, fill).toString('base64')
const ciphertext = b64(32, 7)
const iv = b64(12, 3)
const TS = '2026-12-25T00:00:00.000Z'
const saved = (revision = 1) => Response.json([{ revision, updated_at: TS }])
const validPush = (over: Record<string, unknown> = {}) => ({
  sync_id: id, ciphertext, iv, schema_version: SCHEMA_VERSION, expected_revision: 0, ...over,
})

async function expectStatus(res: Response, statusCode: number) {
  expect(res.status).toBe(statusCode)
  expect(res.headers.get('cache-control')).toBe('no-store')
}

let seq = 0
function post(
  endpoint: 'pull' | 'push' | 'delete',
  payload: unknown,
  opts: { raw?: boolean; type?: string | null; ip?: string; stream?: boolean; ifMatch?: string } = {},
) {
  const text = opts.raw ? String(payload) : JSON.stringify(payload)
  const headers = new Headers({ 'x-forwarded-for': opts.ip ?? `ip-${++seq}` })
  if (opts.type === undefined) headers.set('content-type', 'application/json; charset=utf-8')
  else if (opts.type !== null) headers.set('content-type', opts.type)
  if (opts.ifMatch !== undefined) headers.set('if-match', opts.ifMatch)
  if (opts.stream) {
    const bytes = new TextEncoder().encode(text)
    headers.delete('content-length')
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 30_000) controller.enqueue(bytes.subarray(i, i + 30_000))
        controller.close()
      },
    })
    return new Request(`https://app.test/api/sync/${endpoint}`, { method: 'POST', headers, body, duplex: 'half' } as RequestInit)
  }
  headers.set('content-length', String(Buffer.byteLength(text)))
  return new Request(`https://app.test/api/sync/${endpoint}`, { method: 'POST', headers, body: text })
}

it('reports status from env only with no-store and never calls fetch', async () => {
  const spy = vi.spyOn(globalThis, 'fetch')
  delete process.env.SUPABASE_URL
  delete process.env.SUPABASE_SERVICE_ROLE_KEY
  const disabled = await status()
  await expectStatus(disabled, 200)
  expect(await disabled.json()).toEqual({ enabled: false })
  enable()
  const enabled = await status()
  expect(await enabled.json()).toEqual({ enabled: true })
  expect(spy).not.toHaveBeenCalled()
})

it('returns 503 without env and 415 for non-JSON content types without calling fetch', async () => {
  const spy = vi.spyOn(globalThis, 'fetch')
  delete process.env.SUPABASE_URL
  delete process.env.SUPABASE_SERVICE_ROLE_KEY
  for (const run of [
    () => pull(post('pull', { sync_id: id })),
    () => push(post('push', validPush())),
    () => remove(post('delete', { sync_id: id })),
  ]) {
    const res = await run()
    await expectStatus(res, 503)
    expect(await res.json()).toEqual({ error: 'request_failed' })
  }
  enable()
  await expectStatus(await pull(post('pull', { sync_id: id }, { type: 'text/plain' })), 415)
  await expectStatus(await push(post('push', validPush(), { type: null })), 415)
  expect(spy).not.toHaveBeenCalled()
})

it('validates field formats and strips unknown keys', async () => {
  enable()
  const spy = vi.spyOn(globalThis, 'fetch')
  const nonCanonical = b64(16, 0).slice(0, 21) + 'B=='
  for (const body of [{}, { sync_id: id.toUpperCase() }, { sync_id: 'a'.repeat(63) }]) {
    await expectStatus(await pull(post('pull', body)), 400)
  }
  await expectStatus(await pull(post('pull', '{', { raw: true })), 400)
  for (const over of [
    { sync_id: 'g'.repeat(64) }, { ciphertext: nonCanonical }, { ciphertext: ciphertext.slice(0, -1) },
    { ciphertext: Buffer.from(Array(32).fill(0xfb)).toString('base64url') }, { ciphertext: b64(15) },
    { iv: b64(11) }, { iv: b64(13) }, { schema_version: SCHEMA_VERSION + 1 },
    { expected_revision: -1 }, { expected_revision: 0.5 }, { expected_revision: '0' },
  ]) {
    await expectStatus(await push(post('push', validPush(over))), 400)
  }
  await expectStatus(await remove(post('delete', { sync_id: 1 })), 400)
  expect(spy).not.toHaveBeenCalled()

  spy.mockResolvedValueOnce(saved())
  await expectStatus(await push(post('push', { ...validPush(), extra: 'dropped' })), 200)
  const sent = JSON.parse(String(spy.mock.calls.at(-1)?.[1]?.body))
  expect('extra' in sent).toBe(false)
})

it('handles CAS insert, conditional update, pull and idempotent delete', async () => {
  enable()
  const spy = vi.spyOn(globalThis, 'fetch')
  spy.mockResolvedValueOnce(Response.json([{ revision: 1, updated_at: TS }], { status: 201 }))
  const created = await push(post('push', validPush()))
  await expectStatus(created, 200)
  expect(await created.json()).toEqual({ revision: 1, updated_at: TS })
  const [url, init] = spy.mock.calls.at(-1)!
  expect(String(url)).toBe('https://sync.example.test/rest/v1/synced_plans?select=revision,updated_at')
  expect([init?.method, init?.redirect, init?.cache]).toEqual(['POST', 'error', 'no-store'])
  expect(init?.signal).toBeInstanceOf(AbortSignal)
  const headers = new Headers(init?.headers)
  expect([headers.get('apikey'), headers.get('authorization'), headers.get('prefer')]).toEqual([
    'service-test-key', 'Bearer service-test-key', 'return=representation',
  ])

  spy.mockResolvedValueOnce(new Response(null, { status: 409 }))
  await expectStatus(await push(post('push', validPush())), 409)

  spy.mockResolvedValueOnce(saved(3))
  const updated = await push(post('push', validPush({ ciphertext: b64(40, 5), expected_revision: 2 })))
  expect(await updated.json()).toEqual({ revision: 3, updated_at: TS })
  const [patchUrl, patchInit] = spy.mock.calls.at(-1)!
  expect(patchInit?.method).toBe('PATCH')
  expect(String(patchUrl)).toContain('select=revision,updated_at')
  expect(String(patchUrl)).toContain(`sync_id=eq.${id}`)
  expect(String(patchUrl)).toContain('revision=eq.2')
  expect(JSON.parse(String(patchInit?.body)).revision).toBe(3)

  spy.mockResolvedValueOnce(Response.json([]))
  await expectStatus(await push(post('push', validPush({ expected_revision: 3 }))), 409)

  spy.mockResolvedValueOnce(Response.json([{ ciphertext, iv, schema_version: SCHEMA_VERSION, revision: 3, updated_at: TS }]))
  const pulled = await pull(post('pull', { sync_id: id }))
  expect(await pulled.json()).toEqual({ ciphertext, iv, schema_version: SCHEMA_VERSION, revision: 3, updated_at: TS })
  spy.mockResolvedValueOnce(Response.json([]))
  await expectStatus(await pull(post('pull', { sync_id: id })), 404)

  spy.mockResolvedValueOnce(new Response(null, { status: 204 }))
  const gone = await remove(post('delete', { sync_id: id }))
  await expectStatus(gone, 204)
  expect(await gone.text()).toBe('')
  const [deleteUrl, deleteInit] = spy.mock.calls.at(-1)!
  expect(String(deleteUrl)).toBe(`https://sync.example.test/rest/v1/synced_plans?sync_id=eq.${id}`)
  expect(new Headers(deleteInit?.headers).has('prefer')).toBe(false)
})

it('supports If-Match conditional deletes and rejects malformed revisions', async () => {
  enable()
  const spy = vi.spyOn(globalThis, 'fetch')
  for (const bad of ['', '"0"', '"01"', '3', '"3.0"', '"-1"', '"2147483648"', 'W/"3"', '*', '3, "3"']) {
    await expectStatus(await remove(post('delete', { sync_id: id }, { ifMatch: bad })), 400)
  }
  expect(spy).not.toHaveBeenCalled()

  spy.mockResolvedValueOnce(Response.json([{ revision: 3 }]))
  const gone = await remove(post('delete', { sync_id: id }, { ifMatch: '"3"' }))
  await expectStatus(gone, 204)
  expect(await gone.text()).toBe('')
  const [url, init] = spy.mock.calls.at(-1)!
  expect(String(url)).toBe(
    `https://sync.example.test/rest/v1/synced_plans?sync_id=eq.${id}&revision=eq.3&select=revision`,
  )
  expect([init?.method, init?.redirect, init?.cache, init?.body]).toEqual(['DELETE', 'error', 'no-store', undefined])
  const headers = new Headers(init?.headers)
  expect(headers.get('prefer')).toBe('return=representation')

  spy.mockResolvedValueOnce(Response.json([]))
  const mismatch = await remove(post('delete', { sync_id: id }, { ifMatch: '"3"' }))
  await expectStatus(mismatch, 409)
  expect(await mismatch.json()).toEqual({ error: 'request_failed' })

  spy.mockResolvedValueOnce(Response.json({ revision: 3 }))
  await expectStatus(await remove(post('delete', { sync_id: id }, { ifMatch: '"3"' })), 500)
})

it('treats backend 404s, non-array payloads and fetch failures as 5xx without leaking errors', async () => {
  enable()
  const spy = vi.spyOn(globalThis, 'fetch')
  const calls = [
    () => pull(post('pull', { sync_id: id })),
    () => push(post('push', validPush())),
    () => remove(post('delete', { sync_id: id })),
  ]
  for (const run of calls) {
    spy.mockResolvedValueOnce(new Response('relation does not exist', { status: 404 }))
    const res = await run()
    expect(res.status).toBeGreaterThanOrEqual(500)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ error: 'request_failed' })
  }
  for (const [response, run] of [
    [Response.json({ revision: 1, updated_at: TS }), calls[1]],
    [Response.json([{ revision: 1 }]), calls[1]],
  ] as const) {
    spy.mockResolvedValueOnce(response)
    await expectStatus(await run(), 500)
  }
  spy.mockRejectedValueOnce(new Error('secret network failure'))
  await expectStatus(await remove(post('delete', { sync_id: id })), 500)
  spy.mockRejectedValueOnce(new Error('secret pull failure'))
  await expectStatus(await pull(post('pull', { sync_id: id })), 500)
})

it('enforces exact MAX_SYNC_BYTES request limit on fixed and streamed bodies', async () => {
  enable()
  const spy = vi.spyOn(globalThis, 'fetch')
  const padded = (target: number) => {
    const baseBytes = Buffer.byteLength(JSON.stringify(validPush({ pad: '' })))
    return JSON.stringify(validPush({ pad: 'x'.repeat(target - baseBytes) }))
  }
  const exact = padded(MAX_SYNC_BYTES)
  const over = padded(MAX_SYNC_BYTES + 1)
  expect([Buffer.byteLength(exact), Buffer.byteLength(over)]).toEqual([MAX_SYNC_BYTES, MAX_SYNC_BYTES + 1])

  spy.mockResolvedValueOnce(saved()).mockResolvedValueOnce(saved())
  await expectStatus(await push(post('push', exact, { raw: true })), 200)
  await expectStatus(await push(post('push', exact, { raw: true, stream: true })), 200)
  const overStream = await push(post('push', over, { raw: true, stream: true }))
  await expectStatus(overStream, 413)
  await expectStatus(await push(post('push', over, { raw: true })), 413)
  expect(spy).toHaveBeenCalledTimes(2)
})

it('rate limits per client IP within one instance', async () => {
  enable()
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json([]))
  const ip = '203.0.113.77'
  for (let i = 0; i < 60; i++) expect((await pull(post('pull', { sync_id: id }, { ip }))).status).toBe(404)
  await expectStatus(await pull(post('pull', { sync_id: id }, { ip })), 429)
  await expectStatus(await pull(post('pull', { sync_id: id }, { ip: '203.0.113.78' })), 404)
})
