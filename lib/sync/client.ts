'use client'

import { useEffect, useState } from 'react'
import { type PlanState, parsePlan } from '../plan'
import { MAX_SYNC_BYTES, SCHEMA_VERSION, type SyncRow } from './protocol'
import { decrypt, deriveKeys, encrypt, newSecret, validSecret } from './crypto'

const KEY = 'ordinary.sync.v1'
const DEBOUNCE = 1500
const FETCH_TIMEOUT = 15000
type Meta = { secret: string; revision: number; pending: boolean; recovery?: boolean }
type Props = { ready: boolean; blocked: boolean; plan: PlanState; apply: (plan: PlanState, commitMetadata: () => boolean) => boolean }
type Setters = { enabled: (v: boolean) => void; secret: (v: string | null) => void; revision: (v: number) => void; busy: (v: boolean) => void; status: (v: string) => void; conflict: (v: boolean) => void; broken: (v: boolean) => void; paused: (v: boolean) => void }
type Reply = { status: number; data: unknown }

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const revOf = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)
const bytes = (s: string) => new TextEncoder().encode(s).byteLength
const metaJson = (m: Meta | null) => (m ? JSON.stringify(m) : null)
function asRow(v: unknown): SyncRow | null {
  if (!isRec(v) || typeof v.ciphertext !== 'string' || typeof v.iv !== 'string' || typeof v.schema_version !== 'number') return null
  const revision = revOf(v.revision)
  return revision === null ? null : { ciphertext: v.ciphertext, iv: v.iv, schema_version: v.schema_version, revision, updated_at: String(v.updated_at ?? '') }
}
function readStored(): { meta: Meta | null; bad: boolean } {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (raw === null) return { meta: null, bad: false }
    const v: unknown = JSON.parse(raw)
    if (isRec(v) && typeof v.secret === 'string' && validSecret(v.secret) && revOf(v.revision) !== null && typeof v.pending === 'boolean' && (v.recovery === undefined || typeof v.recovery === 'boolean')) {
      return { meta: { secret: v.secret, revision: v.revision as number, pending: v.pending, ...(v.recovery === true ? { recovery: true } : {}) }, bad: false }
    }
  } catch { return { meta: null, bad: true } }
  return { meta: null, bad: true } // corrupt metadata fails closed and is never deleted here
}
function rawMeta(): string | null | undefined {
  try { return window.localStorage.getItem(KEY) } catch { return undefined }
}
function removeStored(): boolean {
  try { window.localStorage.removeItem(KEY); return window.localStorage.getItem(KEY) === null } catch { return false }
}

function createSync(set: Setters, initialPlan: PlanState) {
  let props: Props = { ready: false, blocked: false, plan: initialPlan, apply: () => false }
  let started = false, gen = 0, timer: ReturnType<typeof setTimeout> | null = null
  let active: 'pull' | 'push' | 'task' | null = null
  let opCtrl: AbortController | null = null, statusCtrl: AbortController | null = null
  let meta: Meta | null = null, deleted = false, conflictRev: number | null = null
  let paused = false, serverOn = false, statusDone = false, statusFailed = false, retryQueued = false, recoveryCheckQueued = false, wasBlocked = false
  let incoming: string | null = null, incomingRetry = true, initialFor: string | null = null, seenJson: string | null = null, cloudJson: string | null = null
  const cryptoOk = typeof crypto !== 'undefined' && Boolean(crypto.subtle)

  const alive = (g: number, secret?: string) => started && !paused && g === gen && (secret === undefined || meta?.secret === secret)
  const showConflict = (rev: number | null) => { conflictRev = rev; if (started) set.conflict(rev !== null) }
  const applyMeta = (m: Meta | null) => { meta = m; if (started) { set.secret(m?.secret ?? null); set.revision(m?.revision ?? 0) } }
  const clearTimer = () => { if (timer !== null) clearTimeout(timer); timer = null }
  const halt = () => {
    gen += 1; opCtrl?.abort(); opCtrl = null; active = null; retryQueued = false; clearTimer()
    if (started) set.busy(false)
  }
  function pauseSync(message: string) {
    paused = true
    halt()
    showConflict(null)
    if (started) { set.paused(true); set.status(message) }
  }

  // Compare-and-swap on metadata prevents stale tabs from resurrecting secrets or clearing others' dirty flags.
  function saveMeta(expected: Meta | null, next: Meta, g?: number): boolean {
    if (!started || paused || (g !== undefined && g !== gen)) return false
    const currentRaw = rawMeta()
    if (currentRaw === undefined) { pauseSync('Local storage is unavailable. Sync paused without changing stored settings.'); return false }
    if (currentRaw !== metaJson(expected)) {
      pauseSync('Sync settings changed in another tab. Reload this page before syncing again.')
      return false
    }
    try {
      window.localStorage.setItem(KEY, metaJson(next)!)
      applyMeta(next)
      return true
    } catch {
      pauseSync('Could not save sync settings locally. Sync paused to protect your data.')
      return false
    }
  }

  async function call(path: string, body: unknown, signal: AbortSignal, cache?: RequestCache, headers: Record<string, string> = {}): Promise<Reply> {
    const ctrl = new AbortController()
    const onAbort = () => ctrl.abort()
    const timeout = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT)
    if (signal.aborted) { ctrl.abort() } else { signal.addEventListener('abort', onAbort, { once: true }) }
    try {
      const res = await fetch(path, {
        method: body === undefined ? 'GET' : 'POST',
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }),
        ...(cache ? { cache } : {}), signal: ctrl.signal,
      })
      const text = res.status === 204 ? '' : await res.text()
      let data: unknown = null
      try { data = text ? JSON.parse(text) : null } catch { data = null }
      return { status: res.status, data }
    } catch { return { status: 0, data: null } } finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort', onAbort)
    }
  }
  async function pullRow(secret: string, signal: AbortSignal): Promise<Reply> {
    try { const { sync_id } = await deriveKeys(secret); return await call('/api/sync/pull', { sync_id }, signal) }
    catch { return { status: 0, data: null } }
  }
  async function pushRow(secret: string, json: string, expected: number, signal: AbortSignal): Promise<Reply & { big?: boolean }> {
    if (bytes(json) > MAX_SYNC_BYTES) return { status: 0, data: null, big: true }
    let body: Record<string, unknown>
    try {
      const { sync_id, key } = await deriveKeys(secret)
      const e = await encrypt(key, json)
      body = { sync_id, ciphertext: e.ciphertext, iv: e.iv, schema_version: e.schema_version, expected_revision: expected }
    } catch { return { status: 0, data: null, big: true } }
    if (bytes(JSON.stringify(body)) > MAX_SYNC_BYTES) return { status: 0, data: null, big: true }
    return call('/api/sync/push', body, signal)
  }

  function run(kind: 'pull' | 'push' | 'task', fn: (g: number, signal: AbortSignal) => Promise<void>): boolean {
    if (!started || paused || (active !== null && !(active === 'pull' && kind !== 'pull'))) return false
    clearTimer(); opCtrl?.abort()
    const ctrl = new AbortController()
    opCtrl = ctrl; active = kind
    const g = ++gen
    set.busy(true)
    Promise.resolve().then(() => fn(g, ctrl.signal)).catch(() => {
      if (alive(g)) set.status('Sync step failed. Local plan is kept; retry on your next edit or when online.')
    }).finally(() => {
      if (g !== gen) return
      active = null; opCtrl = null
      if (started) { set.busy(false); tick() }
    })
    return true
  }
  function schedulePush(delay: number) {
    clearTimer()
    timer = setTimeout(() => {
      timer = null
      if (!meta?.pending || meta.recovery || paused || deleted || conflictRev !== null || !serverOn || !props.ready || props.blocked) return
      if (!run('push', (g, signal) => pushOnce(g, signal))) schedulePush(DEBOUNCE)
    }, delay)
  }
  const pullTask = (g: number, signal: AbortSignal) => pullOnce(false, g, signal)

  function markDeleted(m: Meta) {
    if (meta?.secret !== m.secret) return
    saveMeta(m, { secret: m.secret, revision: m.revision, pending: false })
    if (started) set.revision(0) // Hide link/QR without changing stored revision; unlink stays available.
    deleted = true
    clearTimer(); showConflict(null)
    set.status('Cloud copy deleted. Sync paused so this device will not recreate it; unlink to start over.')
  }
  function applyLocal(nextPlan: PlanState, expected: Meta | null, next: Meta, g: number): boolean {
    if (rawMeta() !== metaJson(expected) || !alive(g)) { pauseSync('Sync settings changed in another tab. Reload this page before syncing again.'); return false }
    let ok = false
    try { ok = props.apply(nextPlan, () => alive(g) && saveMeta(expected, next, g)) } catch { ok = false }
    if (!ok) {
      if (!paused) set.status('Could not save the cloud plan locally. Your plan and link were kept; try again.')
      return false
    }
    // Only mark content synced once both plan and metadata are durably stored.
    cloudJson = JSON.stringify(nextPlan); seenJson = cloudJson
    deleted = false; initialFor = next.secret
    showConflict(null)
    return true
  }

  async function pushOnce(g: number, signal: AbortSignal, keepRev?: number) {
    const m = meta
    if (!m || !alive(g, m.secret) || !serverOn || !props.ready || deleted) return
    if ((m.recovery || conflictRev !== null) && keepRev === undefined) return
    if (props.blocked) { if (keepRev !== undefined) set.status('Finish editing before keeping local changes.'); return }
    if (!saveMeta(m, { ...m, pending: true }, g)) return
    const json = JSON.stringify(props.plan)
    set.status('Syncing...')
    const res = await pushRow(m.secret, json, keepRev ?? m.revision, signal)
    if (!alive(g, m.secret) || !meta) return
    if (res.big) { set.status('Plan is too large to sync (100 KiB limit). It stays saved locally.'); return }
    if (res.status === 409) {
      const pulled = await pullRow(m.secret, signal)
      if (!alive(g, m.secret) || !meta) return
      if (pulled.status === 404) { markDeleted(meta); return }
      const row = pulled.status >= 200 && pulled.status < 300 ? asRow(pulled.data) : null
      const sameMeta = () => Boolean(meta && meta.secret === m.secret && meta.revision === m.revision && meta.pending)
      if (row) {
        let plain: string
        try {
          const { key } = await deriveKeys(m.secret)
          if (!alive(g, m.secret) || !sameMeta()) return
          plain = await decrypt(key, row)
          if (!alive(g, m.secret) || !sameMeta()) return
          parsePlan(JSON.parse(plain))
        } catch {
          if (alive(g, m.secret)) set.status('Cloud plan could not be decrypted or read. Local plan unchanged.')
          return
        }
        if (!alive(g, m.secret) || !meta || !sameMeta()) return
        if (plain === json) {
          const pending = JSON.stringify(props.plan) !== json
          const next: Meta = { secret: m.secret, revision: row.revision, pending }
          if (!saveMeta(meta, next, g)) return
          cloudJson = json; seenJson = json; showConflict(null)
          set.status(pending ? 'New local edits are waiting to sync.' : 'Synced.')
          if (pending && !props.blocked) schedulePush(DEBOUNCE)
          return
        }
      }
      const rev = row ? row.revision : -1
      showConflict(rev)
      set.status('') // The choice panel carries the message without a duplicate banner.
      return
    }
    const rev = isRec(res.data) ? revOf(res.data.revision) : null
    if (res.status < 200 || res.status >= 300 || rev === null) {
      set.status('Sync upload failed (server unavailable). Will retry on your next edit, focus, or when online.')
      return
    }
    const pending = JSON.stringify(props.plan) !== json
    const next: Meta = { secret: m.secret, revision: rev, pending }
    if (!saveMeta(meta, next, g)) return
    cloudJson = json; seenJson = json; showConflict(null)
    set.status(pending ? 'New local edits are waiting to sync.' : 'Synced.')
    if (pending && !props.blocked) schedulePush(DEBOUNCE)
  }

  async function pullOnce(manual: boolean, g: number, signal: AbortSignal) {
    const m = meta
    if (!m || !alive(g, m.secret) || !serverOn || !props.ready) return
    if ((meta?.recovery || conflictRev !== null) && !manual) return
    if (props.blocked) { if (manual) set.status('Finish editing before loading cloud changes.'); return }
    const rev0 = m.revision, json0 = JSON.stringify(props.plan), seen0 = seenJson
    const res = await pullRow(m.secret, signal)
    if (!alive(g, m.secret) || !meta) return
    if (res.status === 404) { markDeleted(meta); return }
    const row = res.status >= 200 && res.status < 300 ? asRow(res.data) : null
    if (!row) { set.status(manual ? 'Could not load cloud changes right now.' : 'Could not check cloud changes; will retry later.'); return }
    if (row.schema_version !== SCHEMA_VERSION || row.revision < 1 || (!manual && row.revision < rev0)) {
      set.status('Cloud revision or version is invalid or older; local plan kept.')
      return
    }
    if (!manual) {
      if (meta.revision !== rev0 || meta.pending || JSON.stringify(props.plan) !== json0) return
      if (row.revision === rev0) {
        let plain: string
        try {
          const { key } = await deriveKeys(m.secret)
          if (!alive(g, m.secret)) return
          plain = await decrypt(key, row)
          if (!alive(g, m.secret)) return
          parsePlan(JSON.parse(plain))
        } catch {
          if (alive(g, m.secret)) set.status('Cloud plan could not be decrypted or read. Local plan unchanged.')
          return
        }
        if (!alive(g, m.secret) || !meta) return
        if (meta.revision !== rev0 || meta.pending || JSON.stringify(props.plan) !== json0) return
        if (plain === json0) { cloudJson = json0; seenJson = json0; set.status('Up to date.'); return }
        if (!saveMeta(meta, { ...meta, pending: true })) return
        schedulePush(0)
        set.status('Found unsynced local changes; uploading them.')
        return
      }
    }
    let nextPlan: PlanState
    try {
      const { key } = await deriveKeys(m.secret)
      if (!alive(g, m.secret)) return
      const plain = await decrypt(key, row)
      if (!alive(g, m.secret)) return
      nextPlan = parsePlan(JSON.parse(plain))
    } catch { if (alive(g, m.secret)) set.status('Cloud plan could not be decrypted or read. Local plan unchanged.'); return }
    if (!alive(g, m.secret) || !meta) return
    if (props.blocked || JSON.stringify(props.plan) !== json0 || seenJson !== seen0 || meta.revision !== rev0 || (!manual && meta.pending)) {
      if (manual) set.status('Local plan changed while loading cloud data; nothing was replaced. Try again if still needed.')
      return
    }
    if (applyLocal(nextPlan, meta, { secret: m.secret, revision: row.revision, pending: false }, g)) {
      set.status(manual ? 'Loaded the latest cloud plan.' : 'Updated from the cloud plan.')
    }
  }

  function resumeStrandedPush() {
    if (meta?.pending && !props.blocked && conflictRev === null && !deleted && !paused) schedulePush(DEBOUNCE)
  }
  function startIncoming(): boolean {
    const secret = incoming
    if (!secret || paused) return false
    return run('task', async (g, signal) => {
      try {
        const { sync_id, key } = await deriveKeys(secret)
        if (!alive(g)) return
        const res = await call('/api/sync/pull', { sync_id }, signal)
        if (!alive(g)) return
        if (res.status === 0 || res.status === 429 || res.status >= 500) { incomingRetry = false; set.status('Could not reach sync right now. Try again shortly.'); return }
        if (res.status === 404) { incoming = null; set.status('No cloud plan exists for that sync link. Nothing was changed.'); resumeStrandedPush(); return }
        const row = res.status >= 200 && res.status < 300 ? asRow(res.data) : null
        if (!row || row.schema_version !== SCHEMA_VERSION) { incoming = null; set.status('That sync link has no readable cloud plan. Nothing was changed.'); resumeStrandedPush(); return }
        if (props.blocked) { set.status('Finish editing before opening the sync link.'); return }
        const plain = await decrypt(key, row)
        if (!alive(g)) return
        const nextPlan = parsePlan(JSON.parse(plain))
        if (!alive(g)) return
        if (props.blocked) { set.status('Finish editing before opening the sync link.'); return }
        // Prompt only for a new secret (same-link openings are handled in tick), after decrypt + validation.
        let yes = false
        try {
          yes = window.confirm('Open this private sync link? Anyone with the link can read and edit your future changes, so open only trusted links. Replace any local plan on this device with the cloud plan?')
        } catch { yes = false }
        if (!yes || !alive(g)) { if (alive(g)) { incoming = null; set.status('Sync link not opened. Current plan unchanged.'); resumeStrandedPush() } return }
        if (applyLocal(nextPlan, meta, { secret, revision: row.revision, pending: false }, g)) {
          incoming = null
          set.secret(secret)
          set.status('Sync link connected. Cloud plan loaded.')
        } else if (alive(g)) { incomingRetry = false; resumeStrandedPush() }
      } catch { if (alive(g)) { incoming = null; set.status('That sync link could not be verified or decrypted. Nothing was changed.'); resumeStrandedPush() } }
    })
  }

  function tick() {
    if (!started || paused || !props.ready) return
    const unblocked = wasBlocked && !props.blocked
    wasBlocked = props.blocked
    if (unblocked) incomingRetry = true
    if (recoveryCheckQueued && statusDone) {
      recoveryCheckQueued = false
      if (serverOn && meta?.recovery && conflictRev === -1 && !props.blocked && !deleted && active === null) {
        checkRecoveryDeleted()
        return
      }
    }
    if (incoming) {
      if (statusDone && !statusFailed && !serverOn) { incoming = null; set.status('Sync is not enabled on this server.'); return }
      if (statusFailed) { set.status('Could not check sync availability. Will retry on focus or when online.'); return }
      if (serverOn && !props.blocked) {
        if (meta?.secret === incoming) { incoming = null; initialFor = null } // Same link: run normal pull/push below.
        else if (incomingRetry) { if (startIncoming()) return }
      }
      if (incoming) return
    }
    if (!serverOn || !meta || deleted || meta.recovery) return
    if (initialFor !== meta.secret) {
      if (meta.pending) { initialFor = meta.secret; schedulePush(0) }
      else if (!props.blocked && conflictRev === null) { initialFor = meta.secret; run('pull', pullTask) }
      return
    }
    if (retryQueued && active === null && !props.blocked && conflictRev === null && meta.pending) { retryQueued = false; schedulePush(0); return }
    if (unblocked && meta.pending && conflictRev === null && !props.blocked) schedulePush(DEBOUNCE)
  }

  async function fetchStatus() {
    if (!started || paused || !cryptoOk || (statusCtrl && !statusCtrl.signal.aborted)) return
    const ctrl = new AbortController()
    statusCtrl = ctrl
    const res = await call('/api/sync/status', undefined, ctrl.signal, 'no-store')
    if (statusCtrl === ctrl) statusCtrl = null
    if (!started || ctrl.signal.aborted || paused) return
    statusDone = true; statusFailed = false
    serverOn = res.status >= 200 && res.status < 300 && isRec(res.data) && res.data.enabled === true
    set.enabled(serverOn)
    if (!serverOn) statusFailed = !(isRec(res.data) && res.data.enabled === false)
    if (statusFailed && meta) set.status('Could not check sync availability. Will retry on your next edit or when online.')
    tick()
  }

  function handleHash() {
    if (!started) return
    const hash = window.location.hash
    if (!hash) return
    const params = new URLSearchParams(hash.slice(1))
    if (!params.has('sync') && !hash.startsWith('#sync')) return
    const secret = /^#sync=([^&]+)$/.exec(hash)?.[1]
    const valid = Boolean(secret) && params.getAll('sync').length === 1 && validSecret(secret!)
    try { window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search) } catch { return }
    if (!valid) { set.status('That sync link is malformed or mixes parameters. Nothing was changed.'); return }
    if (!cryptoOk) { set.status('Encrypted sync is unavailable here (Web Crypto missing), so this sync link was not opened.'); return }
    halt(); incoming = null
    if (paused) return // corrupt storage still scrubs, never links
    incoming = secret!; incomingRetry = true
    set.status('Checking sync link...')
    tick()
  }

  function checkRecoveryDeleted(): void {
    if (active !== null || !meta?.recovery || conflictRev !== -1 || props.blocked || deleted || !serverOn || !props.ready) return
    run('task', async (g, signal) => {
      const m = meta
      if (!m) return
      const pulled = await pullRow(m.secret, signal)
      if (!alive(g, m.secret) || !meta) return
      if (pulled.status === 404) markDeleted(m)
    })
  }
  function retryPull(wantPull: boolean) {
    if (!started || paused) return
    if (statusFailed || !statusDone) {
      if (wantPull && meta?.recovery && conflictRev === -1) recoveryCheckQueued = true
      if (meta?.pending && conflictRev === null) retryQueued = true
      void fetchStatus()
      return
    }
    if (incoming) {
      if (serverOn && props.ready && !props.blocked) { incomingRetry = true; tick() }
      return
    }
    if (wantPull && meta?.recovery && conflictRev === -1 && !props.blocked && !deleted && active === null && serverOn && props.ready) {
      checkRecoveryDeleted()
      return
    }
    if (!serverOn || !props.ready || props.blocked || incoming || !meta || deleted || conflictRev !== null) return
    if (active !== null) { if (meta.pending) retryQueued = true; return }
    if (meta.pending) schedulePush(0)
    else if (wantPull) run('pull', pullTask)
  }
  function onFocus() { retryPull(true) }
  function onOnline() { retryPull(false) }
  function onStorage(e: StorageEvent) {
    if (!started || (e.key !== KEY && e.key !== null)) return
    if (e.storageArea && e.storageArea !== window.localStorage) return
    const stored = readStored()
    // Same-secret writes are routine; saveMeta's on-disk CAS plus the Workspace "another tab changed the plan" autosave guard reconcile divergent tabs at the next real sync step, so ignore without adopting pending/revision.
    if (!stored.bad && stored.meta && meta?.secret === stored.meta.secret) return
    pauseSync('Sync settings changed or were cleared in another tab. Reload this page before syncing again.')
    applyMeta(null) // Clear only this tab's view; leave shared storage untouched.
  }

  return {
    update(next: Props) { props = next },
    start() {
      if (started || typeof window === 'undefined') return
      started = true
      const stored = readStored()
      if (stored.bad) { paused = true; set.broken(true); set.paused(true); set.status('Saved sync settings are unreadable. Sync is paused; the stored key was left untouched.') }
      else {
        applyMeta(stored.meta)
        if (stored.meta?.recovery) showConflict(-1)
      }
      window.addEventListener('hashchange', handleHash)
      window.addEventListener('focus', onFocus)
      window.addEventListener('online', onOnline)
      window.addEventListener('storage', onStorage)
      handleHash()
      if (!cryptoOk) { set.enabled(false); if (meta) set.status('Encrypted sync is unavailable in this browser context (Web Crypto missing).') }
      else if (!paused) void fetchStatus()
    },
    stop() {
      if (!started) return
      started = false
      window.removeEventListener('hashchange', handleHash)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('storage', onStorage)
      halt(); statusCtrl?.abort(); statusCtrl = null
      initialFor = null; seenJson = null; cloudJson = null
    },
    tick,
    enable() {
      if (!started || paused || !cryptoOk || meta || !serverOn || !props.ready) return
      if (props.blocked) { set.status('Resolve the saving warning or finish editing before turning on sync.'); return }
      halt(); showConflict(null); deleted = false
      run('task', async (g, signal) => {
        const secret = newSecret()
        if (!validSecret(secret) || !alive(g)) { set.status('Could not create a sync key.'); return }
        const initial: Meta = { secret, revision: 0, pending: true }
        if (!saveMeta(null, initial, g)) { if (!paused) set.status('Local storage could not save the sync key. Sync was not enabled.'); return }
        incoming = null; incomingRetry = true
        initialFor = secret; cloudJson = null; seenJson = JSON.stringify(props.plan)
        set.status('Saving first sync copy...')
        await pushOnce(g, signal)
      })
    },
    unlink(): boolean {
      const had = meta !== null || rawMeta() != null
      halt()
      const ok = removeStored()
      if (!ok) {
        paused = true
        set.paused(true)
        set.status('Could not remove saved sync settings from this browser. Sync is paused here; retry unlink or clear site data.')
        return false
      }
      applyMeta(null)
      paused = false
      set.broken(false)
      set.paused(false)
      deleted = false; incoming = null; initialFor = null; seenJson = null; cloudJson = null
      showConflict(null)
      set.status(had ? 'Sync unlinked on this device. Local plan kept.' : '')
      if (!statusDone && !statusFailed) void fetchStatus()
      return true
    },
    rotate() {
      const m = meta
      if (!started || paused || !m || !serverOn || !props.ready || deleted || conflictRev !== null || active !== null) return
      run('task', async (g, signal) => {
        if (props.blocked || !alive(g, m.secret)) { set.status('Finish editing before rotating the sync link.'); return }
        const before = await pullRow(m.secret, signal)
        if (!alive(g, m.secret) || !meta) return
        if (before.status === 404) { markDeleted(meta); return }
        const remoteRow = before.status >= 200 && before.status < 300 ? asRow(before.data) : null
        if (!remoteRow) { set.status('Could not verify current cloud copy. Rotation cancelled; old link unchanged.'); return }
        if (remoteRow.revision !== m.revision || remoteRow.schema_version !== SCHEMA_VERSION) {
          showConflict(remoteRow.revision)
          set.status('')
          return
        }
        const nextSecret = newSecret(), json = JSON.stringify(props.plan)
        if (!validSecret(nextSecret)) { set.status('Could not generate a new sync key.'); return }
        const up = await pushRow(nextSecret, json, 0, signal)
        if (!alive(g, m.secret)) return
        const rev = isRec(up.data) ? revOf(up.data.revision) : null
        if (up.big || up.status < 200 || up.status >= 300 || rev === null) {
          set.status(up.big ? 'Plan is too large to sync. Rotation was not started.' : 'Could not upload a new sync copy. Old link is unchanged.')
          return
        }
        const { sync_id: oldId } = await deriveKeys(m.secret)
        const cur = meta
        if (!cur || !alive(g, m.secret)) return
        const nextMeta: Meta = { secret: nextSecret, revision: rev, pending: JSON.stringify(props.plan) !== json }
        if (!saveMeta(cur, nextMeta, g)) return
        incoming = null; incomingRetry = true
        cloudJson = json; seenJson = JSON.stringify(props.plan); initialFor = nextSecret; deleted = false
        showConflict(null)
        const del = await call('/api/sync/delete', { sync_id: oldId }, signal, undefined, { 'If-Match': `"${m.revision}"` })
        if (!alive(g, nextSecret)) return
        if (del.status === 409) {
          const pulled = await pullRow(m.secret, signal)
          if (!alive(g, nextSecret)) return
          set.status(pulled.status === 404
            ? 'The old sync copy was already deleted elsewhere, so only the new link is active.'
            : 'Old link changed elsewhere, so its copy was left intact and is still active. New link is active; both copies were preserved.')
          if (nextMeta.pending && !props.blocked) schedulePush(DEBOUNCE)
          return
        }
        const ok = del.status >= 200 && del.status < 300
        set.status(ok
          ? (nextMeta.pending ? 'Link rotated. New local edits are waiting to sync.' : 'Sync link rotated and old copy deleted. Only the new link receives updates.')
          : 'Partial failure: new link is active, but old link is still accessible because its copy could not be deleted.')
        if (nextMeta.pending && !props.blocked) schedulePush(DEBOUNCE)
      })
    },
    loadCloud() {
      if (!meta || paused) return
      if (!serverOn || !props.ready) { set.status('Could not reach sync right now. Try again shortly.'); return }
      run('task', (g, signal) => pullOnce(true, g, signal))
    },
    keepLocal() {
      const m = meta
      if (!started || paused || conflictRev === null || !m) return
      if (props.blocked) { set.status('Finish editing before keeping local changes.'); return }
      if (!serverOn || !props.ready) { set.status('Could not reach sync right now. Try again shortly.'); return }
      run('task', async (g, signal) => {
        let rev = conflictRev
        if (rev === null || rev < 0) {
          const pulled = await pullRow(m.secret, signal)
          if (!alive(g) || !meta) return
          if (pulled.status === 404) { markDeleted(meta); return }
          const row = pulled.status >= 200 && pulled.status < 300 ? asRow(pulled.data) : null
          if (!row) { set.status('Could not check the cloud revision. Local plan unchanged.'); return }
          rev = row.revision; showConflict(rev)
        }
        await pushOnce(g, signal, rev)
      })
    },
    baseline(json: string) {
      if (!started) return
      seenJson = json
    },
    markRecovery(): boolean {
      if (!meta) return true // Only already-linked devices, never local-only or fresh links.
      if (!started || paused) return false
      if (meta.recovery) { if (conflictRev === null) showConflict(-1); return true }
      clearTimer()
      if (!saveMeta(meta, { ...meta, pending: true, recovery: true })) return false
      showConflict(-1)
      return true
    },
    saved(plan: PlanState) {
      if (!started || paused || !meta || deleted || meta.recovery) return
      const json = JSON.stringify(plan)
      if (seenJson === null) { seenJson = json; return }
      if (json === seenJson) return
      seenJson = json
      if (cloudJson !== null && json === cloudJson) {
        if (meta.pending && conflictRev === null && active === null) saveMeta(meta, { ...meta, pending: false })
        if (!meta.pending) clearTimer()
        return
      }
      if (!saveMeta(meta, { ...meta, pending: true })) return
      if (statusFailed) { if (conflictRev === null) retryQueued = true; void fetchStatus(); return }
      if (conflictRev !== null || !serverOn || !props.ready || props.blocked) return
      schedulePush(DEBOUNCE)
    },
  }
}

export function useSync(props: Props) {
  const { ready, blocked, plan } = props
  const [enabled, setEnabled] = useState(false), [secret, setSecret] = useState<string | null>(null)
  const [revision, setRevision] = useState(0), [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(''), [conflict, setConflict] = useState(false), [broken, setBroken] = useState(false), [paused, setPaused] = useState(false)
  const [ctl] = useState(() => createSync({ enabled: setEnabled, secret: setSecret, revision: setRevision, busy: setBusy, status: setStatus, conflict: setConflict, broken: setBroken, paused: setPaused }, plan))

  useEffect(() => { ctl.update(props) })
  useEffect(() => { ctl.start(); return () => ctl.stop() }, [ctl])
  useEffect(() => { ctl.tick() }, [ctl, ready, blocked, enabled, secret, revision])

  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const publishedLink = revision > 0 && secret && origin ? `${origin}/plan#sync=${secret}` : ''
  return {
    enabled, linked: secret !== null, broken, paused, busy, status, conflict,
    link: publishedLink,
    enable: ctl.enable, unlink: ctl.unlink, rotate: ctl.rotate, loadCloud: ctl.loadCloud, keepLocal: ctl.keepLocal, saved: ctl.saved, markRecovery: ctl.markRecovery, baseline: ctl.baseline,
  }
}
