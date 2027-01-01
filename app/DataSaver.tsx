'use client'

import {useSyncExternalStore} from 'react'

const KEY = 'ord-data-saver'
let enabled = false
if (typeof window !== 'undefined') {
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
      <input type="checkbox" aria-describedby="data-saver-help" checked={on} onChange={e => setDataSaver(e.target.checked)}/>
      Limit link preloading to save data
    </label>
    <span id="data-saver-help">On future visits, links load when you hover, focus or tap. Taps may take longer on slow connections. Pages that haven’t loaded yet won’t open offline.</span>
  </div>
}
