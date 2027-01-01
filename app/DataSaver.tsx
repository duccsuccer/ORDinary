'use client'

import {useSyncExternalStore} from 'react'

const KEY = 'ord-data-saver'
let enabled = false
if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
  try {enabled = window.localStorage.getItem(KEY) === '1'} catch {}
}
const listeners = new Set<() => void>()
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {listeners.delete(fn)}
}
function emit() {for (const fn of listeners) fn()}
function hasSaveData() {
  return typeof navigator !== 'undefined' &&
    (navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData === true
}
const getAvailable = () => hasSaveData()
const getEnabled = () => enabled
const serverFalse = () => false

export function setDataSaver(next: boolean) {
  enabled = next
  try {localStorage.setItem(KEY, next ? '1' : '0')} catch {}
  emit()
}

export function useDataSaver() {
  const available = useSyncExternalStore(subscribe, getAvailable, serverFalse)
  const on = useSyncExternalStore(subscribe, getEnabled, serverFalse)
  return available && on
}

export default function DataSaverBanner() {
  const available = useSyncExternalStore(subscribe, getAvailable, serverFalse)
  const on = useSyncExternalStore(subscribe, getEnabled, serverFalse)
  if (!available) return null
  return <div className="dataSaver" role="region" aria-label="Data saving">
    <label>
      <input type="checkbox" checked={on} onChange={e => setDataSaver(e.target.checked)}/>
      Save data: limit link preloading
    </label>
    <span>Pages load on hover, focus or tap instead of ahead of time. A direct tap on a slow connection is slower, and offline links need hover or focus first. Applies to new page loads.</span>
  </div>
}
