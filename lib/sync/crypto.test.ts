import { expect, it } from 'vitest'
import { decrypt, deriveKeys, encrypt, newSecret, validSecret } from './crypto'
import { MAX_SYNC_BYTES, SCHEMA_VERSION, type SyncRow } from './protocol'

function rowOf(enc: Awaited<ReturnType<typeof encrypt>>, overrides: Partial<SyncRow> = {}): SyncRow {
  return { ...enc, revision: 1, updated_at: '2026-12-25T00:00:00.000Z', ...overrides }
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function flipFirst(value: string): string {
  return (value[0] === 'A' ? 'B' : 'A') + value.slice(1)
}

it('creates and strictly validates canonical base64url secrets', () => {
  const secret = newSecret()
  expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/)
  expect(validSecret(secret)).toBe(true)
  expect(newSecret()).not.toBe(secret)

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  const last = alphabet.indexOf(secret[secret.length - 1])
  expect(last % 4).toBe(0)
  const nonCanonical = secret.slice(0, -1) + alphabet[last + 1]
  expect(validSecret(nonCanonical)).toBe(false)

  const bad = [
    '',
    secret + '=',
    secret.slice(0, -1),
    secret + 'A',
    secret.replace(/.$/, '+'),
    secret.replace(/.$/, '/'),
    'A'.repeat(42),
    'A'.repeat(44),
    ' ' + secret.slice(1),
    null as unknown as string,
  ]
  for (const value of bad) expect(validSecret(value), String(value)).toBe(false)
})

it('derives a stable sync id and nonextractable AES-GCM key', async () => {
  const secret = newSecret()
  const a = await deriveKeys(secret)
  const b = await deriveKeys(secret)
  expect(a.sync_id).toMatch(/^[0-9a-f]{64}$/)
  expect(a.sync_id).toBe(b.sync_id)
  expect(a.key.extractable).toBe(false)
  expect(a.key.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 })
  expect([...a.key.usages].sort()).toEqual(['decrypt', 'encrypt'])
  await expect(crypto.subtle.exportKey('raw', a.key)).rejects.toThrow()

  const other = await deriveKeys(newSecret())
  expect(other.sync_id).not.toBe(a.sync_id)
  const enc = await encrypt(a.key, '{"same":true}')
  await expect(decrypt(b.key, rowOf(enc))).resolves.toBe('{"same":true}')
  await expect(deriveKeys('bad')).rejects.toThrow()
})

it('roundtrips unicode JSON with standard base64 ciphertext and iv', async () => {
  const { key } = await deriveKeys(newSecret())
  const json = JSON.stringify({
    greeting: '你好 🌏 café — ñ',
    emoji: '👩🏽‍💻',
    nested: [1, true, null],
    quote: '"\\',
  })
  const enc = await encrypt(key, json)
  expect(SCHEMA_VERSION).toBe(1)
  expect(enc.schema_version).toBe(1)
  expect(enc.iv).toMatch(/^[A-Za-z0-9+/]{16}$/)
  expect(atob(enc.iv)).toHaveLength(12)
  expect(enc.ciphertext).toMatch(/^[A-Za-z0-9+/]+={0,2}$/)
  expect(enc.ciphertext).not.toMatch(/[-_]/)
  const row = rowOf(enc, { revision: 3, updated_at: '2026-12-25T00:00:00.000Z' })
  await expect(decrypt(key, row)).resolves.toBe(json)
  await expect(decrypt(key, rowOf(await encrypt(key, '')))).resolves.toBe('')
})

it('uses a fresh random IV for every write', async () => {
  const { key } = await deriveKeys(newSecret())
  const rows = await Promise.all(Array.from({ length: 5 }, () => encrypt(key, '{"same":1}')))
  expect(new Set(rows.map(r => r.iv)).size).toBe(rows.length)
  expect(new Set(rows.map(r => r.ciphertext)).size).toBe(rows.length)
  for (const row of rows) await expect(decrypt(key, rowOf(row))).resolves.toBe('{"same":1}')
})

it('rejects wrong keys, tampering and schema mismatches', async () => {
  const a = await deriveKeys(newSecret())
  const b = await deriveKeys(newSecret())
  const enc = await encrypt(a.key, '{"plan":"private"}')
  const row = rowOf(enc)
  await expect(decrypt(b.key, row)).rejects.toThrow()
  await expect(decrypt(a.key, { ...row, ciphertext: flipFirst(enc.ciphertext) })).rejects.toThrow()
  await expect(decrypt(a.key, { ...row, iv: flipFirst(enc.iv) })).rejects.toThrow()
  await expect(decrypt(a.key, { ...row, schema_version: SCHEMA_VERSION + 1 })).rejects.toThrow()
  await expect(
    decrypt(a.key, { ...row, schema_version: String(SCHEMA_VERSION) as unknown as number }),
  ).rejects.toThrow()

  // Same key without the schema-bound AAD must not authenticate.
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    a.key,
    new TextEncoder().encode('{"plan":"private"}'),
  )
  await expect(
    decrypt(a.key, { ...row, ciphertext: toBase64(new Uint8Array(ciphertext)), iv: toBase64(iv) }),
  ).rejects.toThrow()
})

it('rejects malformed rows before decrypting', async () => {
  const { key } = await deriveKeys(newSecret())
  const enc = await encrypt(key, '{}')
  const row = rowOf(enc)
  const bad: Array<[string, SyncRow]> = [
    ['null row', null as unknown as SyncRow],
    ['empty iv', { ...row, iv: '' }],
    ['wrong iv length', { ...row, iv: toBase64(new Uint8Array(11)) }],
    ['iv not base64', { ...row, iv: 'not base64!' }],
    ['iv base64url', { ...row, iv: 'A'.repeat(15) + '-' }],
    ['iv extra padding', { ...row, iv: toBase64(new Uint8Array(12)) + '=' }],
    ['iv with whitespace', { ...row, iv: 'AAAA AAAAAAAAAA' }],
    ['empty ciphertext', { ...row, ciphertext: '' }],
    ['huge ciphertext', { ...row, ciphertext: 'A'.repeat(200000) }],
    ['ciphertext too short', { ...row, ciphertext: toBase64(new Uint8Array(15)) }],
    ['ciphertext not base64', { ...row, ciphertext: '!!!!' }],
    ['ciphertext noncanonical', { ...row, ciphertext: 'AB==' }],
    ['ciphertext non-string', { ...row, ciphertext: 42 as unknown as string }],
  ]
  for (const [label, value] of bad) {
    await expect(decrypt(key, value), label).rejects.toThrow()
  }
})

it('enforces the sync byte limit on plaintext and ciphertext', async () => {
  const { key } = await deriveKeys(newSecret())
  await expect(encrypt(key, 'a'.repeat(MAX_SYNC_BYTES + 1))).rejects.toThrow(/too large/)
  await expect(encrypt(key, 'é'.repeat(MAX_SYNC_BYTES / 2 + 1))).rejects.toThrow(/too large/)
  const max = 'a'.repeat(MAX_SYNC_BYTES)
  const enc = await encrypt(key, max)
  await expect(decrypt(key, rowOf(enc))).resolves.toBe(max)

  const oversized = toBase64(new Uint8Array(MAX_SYNC_BYTES + 17))
  await expect(decrypt(key, { ...rowOf(enc), ciphertext: oversized })).rejects.toThrow(/too large/)
})
