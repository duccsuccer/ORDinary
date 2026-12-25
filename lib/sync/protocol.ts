// Shared wire contract for encrypted planner sync rows.
// No DOM, storage or network access.

export const SCHEMA_VERSION = 1 as const
export const MAX_SYNC_BYTES = 102400

export type SyncRow = {
  ciphertext: string
  iv: string
  schema_version: number
  revision: number
  updated_at: string
}
