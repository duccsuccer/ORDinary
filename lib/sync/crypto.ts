// Native browser Web Crypto E2EE for planner sync.
// No storage or network access. Secrets never leave the caller.

import { MAX_SYNC_BYTES, SCHEMA_VERSION, type SyncRow } from './protocol'

const SECRET_BYTES = 32
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/
const IV_BYTES = 12
const TAG_BYTES = 16
const MAX_CIPHERTEXT_BYTES = MAX_SYNC_BYTES + TAG_BYTES
const MAX_CIPHERTEXT_B64_LENGTH = 4 * Math.ceil(MAX_CIPHERTEXT_BYTES / 3)

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

// Distinct HKDF info strings separate the sync id and encryption key domains.
const HKDF_SALT = encoder.encode('ordinary-sync-v1')
const SYNC_ID_INFO = encoder.encode('ordinary-sync-v1:sync-id')
const SYNC_KEY_INFO = encoder.encode('ordinary-sync-v1:aes-gcm-256')
const AAD_PREFIX = 'ordinary-sync-v1:schema:'

function encodeBase64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function encodeBase64Url(bytes: Uint8Array): string {
  return encodeBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const bytes = Uint8Array.from(atob(value), char => char.charCodeAt(0))
  // Roundtrip equality rejects non-alphabet characters and non-canonical padding/bits.
  if (encodeBase64(bytes) !== value) throw new Error('Invalid base64')
  return bytes
}

function decodeSecret(secret: string): Uint8Array<ArrayBuffer> {
  const base64 = secret.replace(/-/g, '+').replace(/_/g, '/') + '='
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0))
}

function toHex(bytes: Uint8Array): string {
  let hex = ''
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0')
  return hex
}

export function newSecret(): string {
  return encodeBase64Url(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)))
}

export function validSecret(secret: string): boolean {
  if (typeof secret !== 'string' || !SECRET_PATTERN.test(secret)) return false
  const bytes = decodeSecret(secret)
  return bytes.length === SECRET_BYTES && encodeBase64Url(bytes) === secret
}

export async function deriveKeys(secret: string): Promise<{ sync_id: string; key: CryptoKey }> {
  if (!validSecret(secret)) throw new Error('Invalid sync secret')
  const material = await crypto.subtle.importKey(
    'raw',
    decodeSecret(secret),
    'HKDF',
    false,
    ['deriveBits', 'deriveKey'],
  )
  const [idBits, key] = await Promise.all([
    crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: HKDF_SALT, info: SYNC_ID_INFO },
      material,
      256,
    ),
    crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: HKDF_SALT, info: SYNC_KEY_INFO },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    ),
  ])
  return { sync_id: toHex(new Uint8Array(idBits)), key }
}

export async function encrypt(
  key: CryptoKey,
  json: string,
): Promise<{ ciphertext: string; iv: string; schema_version: number }> {
  if (typeof json !== 'string') throw new Error('Invalid sync payload')
  const plaintext = encoder.encode(json)
  if (plaintext.byteLength > MAX_SYNC_BYTES) throw new Error('Sync payload too large')
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(`${AAD_PREFIX}${SCHEMA_VERSION}`), tagLength: 128 },
    key,
    plaintext,
  )
  return {
    ciphertext: encodeBase64(new Uint8Array(encrypted)),
    iv: encodeBase64(iv),
    schema_version: SCHEMA_VERSION,
  }
}

export async function decrypt(key: CryptoKey, row: SyncRow): Promise<string> {
  if (!row || typeof row !== 'object') throw new Error('Invalid sync row')
  if (row.schema_version !== SCHEMA_VERSION) throw new Error('Unsupported sync schema')
  if (typeof row.iv !== 'string' || row.iv.length !== 16) throw new Error('Invalid iv')
  if (
    typeof row.ciphertext !== 'string' ||
    row.ciphertext.length === 0 ||
    row.ciphertext.length % 4 !== 0
  ) {
    throw new Error('Invalid ciphertext')
  }
  if (row.ciphertext.length > MAX_CIPHERTEXT_B64_LENGTH) throw new Error('Sync payload too large')

  const iv = fromBase64(row.iv)
  const ciphertext = fromBase64(row.ciphertext)
  if (iv.byteLength !== IV_BYTES) throw new Error('Invalid iv')
  if (ciphertext.byteLength < TAG_BYTES) throw new Error('Invalid ciphertext')
  if (ciphertext.byteLength > MAX_CIPHERTEXT_BYTES) throw new Error('Sync payload too large')
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(`${AAD_PREFIX}${SCHEMA_VERSION}`), tagLength: 128 },
    key,
    ciphertext,
  )
  return decoder.decode(plaintext)
}
