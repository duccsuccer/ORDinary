import { z } from 'zod'
import { MAX_SYNC_BYTES, SCHEMA_VERSION } from './protocol'

type Config = { url: string; key: string }
const NO_STORE = { 'Cache-Control': 'no-store' }
const hits = new Map<string, { count: number; resetAt: number }>()
const RATE_MAX = 60
const RATE_WINDOW_MS = 60_000
const MAX_KEYS = 1024

function envConfig(): Config | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '')
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return url && key ? { url, key } : null
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE })
const fail = (status: number) => json({ error: 'request_failed' }, status)

function base64Bytes(value: string): Buffer | null {
  if (!value || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null
  const bytes = Buffer.from(value, 'base64')
  return bytes.toString('base64') === value ? bytes : null
}

const syncId = z.string().regex(/^[0-9a-f]{64}$/)
const idSchema = z.object({ sync_id: syncId })
const pushSchema = z.object({
  sync_id: syncId,
  ciphertext: z.string().refine(value => {
    const bytes = base64Bytes(value)
    return bytes !== null && bytes.length >= 16
  }),
  iv: z.string().refine(value => base64Bytes(value)?.length === 12),
  schema_version: z.literal(SCHEMA_VERSION),
  expected_revision: z.number().int().min(0).max(2_147_483_646),
})
const storedSchema = z.array(z.object({
  ciphertext: z.string(),
  iv: z.string(),
  schema_version: z.number().int(),
  revision: z.number().int(),
  updated_at: z.string(),
}))
const savedSchema = z.array(z.object({ revision: z.number().int().min(1), updated_at: z.string() }))
const deletedSchema = z.array(z.object({ revision: z.number().int().min(1) }))

async function readBody(request: Request): Promise<{ data: unknown } | { status: number }> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_SYNC_BYTES) return { status: 413 }
  if (!request.body) return { status: 400 }
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > MAX_SYNC_BYTES) return { status: 413 }
      chunks.push(value)
    }
    const raw = Buffer.concat(chunks, size)
    return { data: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) }
  } catch {
    return { status: 400 }
  } finally {
    reader.releaseLock()
  }
}

function limited(request: Request): boolean {
  const now = Date.now()
  const ip = (request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')?.trim()
    || 'unknown').slice(0, 64)
  // shortcut: in-memory fixed-window limit (60/min/IP, <=1024 keys) is a per-instance ceiling and trusts proxy IP headers; use a shared store across instances or under abuse.
  let hit = hits.get(ip)
  if (!hit || hit.resetAt <= now) {
    if (hits.size >= MAX_KEYS) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key)
      if (hits.size >= MAX_KEYS) {
        const oldest = hits.keys().next().value
        if (oldest !== undefined) hits.delete(oldest)
      }
    }
    hit = { count: 0, resetAt: now + RATE_WINDOW_MS }
    hits.set(ip, hit)
  }
  return ++hit.count > RATE_MAX
}

async function intake(request: Request): Promise<{ config: Config; data: unknown } | Response> {
  const config = envConfig()
  if (!config) return fail(503)
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return fail(415)
  if (limited(request)) return fail(429)
  const body = await readBody(request)
  return 'status' in body ? fail(body.status) : { config, data: body.data }
}

function dbFetch(config: Config, method: string, query = '', body?: Record<string, unknown>, prefer = false) {
  return fetch(`${config.url}/rest/v1/synced_plans${query}`, {
    method,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      Accept: 'application/json',
      ...(body || prefer ? { Prefer: 'return=representation' } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  })
}

export function getSyncStatus(): Response {
  return json({ enabled: envConfig() !== null })
}

export async function pullPlan(request: Request): Promise<Response> {
  try {
    const input = await intake(request)
    if (input instanceof Response) return input
    const parsed = idSchema.safeParse(input.data)
    if (!parsed.success) return fail(400)
    const res = await dbFetch(input.config, 'GET', `?sync_id=eq.${parsed.data.sync_id}&select=ciphertext,iv,schema_version,revision,updated_at`)
    if (!res.ok) return fail(500)
    const rows = storedSchema.safeParse(await res.json())
    if (!rows.success) return fail(500)
    return rows.data[0] ? json(rows.data[0]) : fail(404)
  } catch {
    return fail(500)
  }
}

export async function pushPlan(request: Request): Promise<Response> {
  try {
    const input = await intake(request)
    if (input instanceof Response) return input
    const parsed = pushSchema.safeParse(input.data)
    if (!parsed.success) return fail(400)
    const { sync_id, ciphertext, iv, schema_version, expected_revision } = parsed.data
    const insert = expected_revision === 0
    const now = new Date().toISOString()
    const body = insert
      ? { sync_id, ciphertext, iv, schema_version, revision: 1, updated_at: now }
      : { ciphertext, iv, schema_version, revision: expected_revision + 1, updated_at: now }
    const query = insert
      ? '?select=revision,updated_at'
      : `?select=revision,updated_at&sync_id=eq.${sync_id}&revision=eq.${expected_revision}`
    const res = await dbFetch(input.config, insert ? 'POST' : 'PATCH', query, body)
    if (res.status === 409) return fail(409)
    if (!res.ok) return fail(500)
    const rows = savedSchema.safeParse(await res.json())
    if (!rows.success) return fail(500)
    return rows.data[0] ? json(rows.data[0]) : fail(409)
  } catch {
    return fail(500)
  }
}

export async function deletePlan(request: Request): Promise<Response> {
  try {
    const input = await intake(request)
    if (input instanceof Response) return input
    const parsed = idSchema.safeParse(input.data)
    if (!parsed.success) return fail(400)
    const match = request.headers.get('if-match')
    let revision: number | undefined
    if (match !== null) {
      const digits = /^"([1-9][0-9]{0,9})"$/.exec(match)?.[1]
      revision = digits === undefined ? undefined : Number(digits)
      if (!revision || revision > 2_147_483_647) return fail(400)
    }
    const { sync_id } = parsed.data
    const res = revision === undefined
      ? await dbFetch(input.config, 'DELETE', `?sync_id=eq.${sync_id}`)
      : await dbFetch(input.config, 'DELETE', `?sync_id=eq.${sync_id}&revision=eq.${revision}&select=revision`, undefined, true)
    if (!res.ok) return fail(500)
    if (revision !== undefined) {
      const rows = deletedSchema.safeParse(await res.json())
      if (!rows.success) return fail(500)
      if (!rows.data[0]) return fail(409)
    }
    return new Response(null, { status: 204, headers: NO_STORE })
  } catch {
    return fail(500)
  }
}
