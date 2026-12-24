import { choice, expect, host, test, type Choice } from '@anomaly/tear/mbt'
import { Window } from 'happy-dom'
import { addDaysIso } from '../../lib/dates'
import { eventGroup, eventKind, KIND_LABELS } from '../../app/month/logic'

type UiAction =
  | { kind: 'prev' }
  | { kind: 'next' }
  | { kind: 'today' }
  | { kind: 'milestone' }
  | { kind: 'select'; index: number }
  | { kind: 'key'; key: 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End' }
  | { kind: 'filterGroup'; value: string }
  | { kind: 'filterKind'; value: string }
type Snap = {
  month: string
  gridLabel: string
  firstDate: string
  cellCount: number
  selectedDate: string | null
  focusedDate: string | null
  selectedLabel: string
  detailsTitles: string[]
  detailsText: string
  groups: string[]
  groupPressed: string
  kinds: string[]
  kindPressed: string
  milestoneDisabled: boolean
  todayDisabled: boolean
}
type Core = { date: string | null; titles: string[] }
type App = {
  container: HTMLElement
  root: { unmount(): void }
  act: (run: () => void | Promise<void>) => Promise<void>
}

let initialized: Promise<{ React: typeof import('react'); createRoot: typeof import('react-dom/client').createRoot; Month: typeof import('../../app/month/Month').default; events: ReturnType<typeof import('../../lib/export').normalizeEvents> }> | null = null
let win: Window | null = null

function setup() {
  if (initialized) return initialized
  initialized = (async () => {
    win = new Window({ url: 'http://localhost/' })
    const g = globalThis as Record<string, unknown>
    for (const key of ['document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'localStorage', 'sessionStorage', 'MutationObserver', 'DOMParser']) {
      g[key] = (win as unknown as Record<string, unknown>)[key]
    }
    g.window = win
    g.getComputedStyle = win.getComputedStyle.bind(win)
    g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0) as unknown as number
    g.cancelAnimationFrame = (id: number) => clearTimeout(id)
    g.IS_REACT_ACT_ENVIRONMENT = true
    const React = await import('react')
    const { createRoot } = await import('react-dom/client')
    const { default: Month } = await import('../../app/month/Month')
    const { buildCalendarEvents } = await import('../../app/overview/engine')
    const { schoolsFor } = await import('../../lib/qualifications')
    const { normalizeEvents } = await import('../../lib/export')
    const events = normalizeEvents(buildCalendarEvents(schoolsFor('Polytechnic Diploma'), { today: '2026-12-24', ord: '2027-08-01', status: 'Serving' }))
    return { React, createRoot, Month, events }
  })()
  return initialized
}

function text(el: Element | null | undefined) {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function readSnap(container: HTMLElement): Snap {
  const month = container.querySelector('[role="group"][aria-label="Month selector"] h3')?.textContent?.trim() ?? ''
  const grid = container.querySelector('[role="grid"]') as HTMLElement | null
  const gridLabel = grid?.getAttribute('aria-label') ?? ''
  const gridCells = Array.from(container.querySelectorAll('[role="gridcell"]')) as HTMLElement[]
  const firstDate = gridCells[0]?.dataset.date ?? ''
  const selected = gridCells.find((cell) => cell.getAttribute('aria-selected') === 'true')
  const details = grid?.nextElementSibling as HTMLElement | null
  const detailsTitles = details ? Array.from(details.querySelectorAll('li strong')).map((el) => text(el)) : []
  const group = container.querySelector('[role="group"][aria-label="Filter by university"]')
  const kind = container.querySelector('[role="group"][aria-label="Filter by event type"]')
  const chips = (root: Element | null) => Array.from(root?.querySelectorAll('button') ?? []).map((b) => ({ value: text(b), pressed: b.getAttribute('aria-pressed') === 'true' }))
  const groups = chips(group)
  const kinds = chips(kind)
  const jumps = Array.from(container.querySelectorAll('button')).filter((b) => ['Today', 'Next milestone'].includes(text(b))) as HTMLButtonElement[]
  return {
    month,
    gridLabel,
    firstDate,
    cellCount: gridCells.length,
    selectedDate: selected?.dataset.date ?? null,
    focusedDate: ((globalThis.document.activeElement as HTMLElement | null)?.dataset?.date) ?? null,
    selectedLabel: selected?.getAttribute('aria-label') ?? '',
    detailsTitles,
    detailsText: text(details),
    groups: groups.map((c) => c.value),
    groupPressed: groups.find((c) => c.pressed)?.value ?? '',
    kinds: kinds.map((c) => c.value),
    kindPressed: kinds.find((c) => c.pressed)?.value ?? '',
    milestoneDisabled: jumps.find((b) => text(b) === 'Next milestone')?.disabled ?? true,
    todayDisabled: jumps.find((b) => text(b) === 'Today')?.disabled ?? true,
  }
}

const monthHost = host<App, UiAction, Snap, Snap>({
  open: async () => {
    const libs = await setup()
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = libs.createRoot(container)
    await libs.React.act(async () => {
      root.render(libs.React.createElement(libs.Month, { events: libs.events, today: '2026-12-24' }))
    })
    return {
      container,
      root,
      act: async (run) => { await libs.React.act(async () => { await run() }) },
    }
  },
  act: async (app, action) => {
    const buttons = () => Array.from(app.container.querySelectorAll('button')) as HTMLButtonElement[]
    if (action.kind === 'prev' || action.kind === 'next') {
      const label = action.kind === 'prev' ? 'Previous month' : 'Next month'
      const button = app.container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement
      await app.act(() => { button.click() })
    } else if (action.kind === 'today' || action.kind === 'milestone') {
      const label = action.kind === 'today' ? 'Today' : 'Next milestone'
      const button = buttons().find((b) => text(b) === label)!
      await app.act(() => { button.click() })
    } else if (action.kind === 'select') {
      const cell = app.container.querySelectorAll('[role="gridcell"]')[action.index] as HTMLButtonElement | undefined
      if (!cell) throw new Error('missing gridcell ' + action.index)
      await app.act(() => { cell.click() })
    } else if (action.kind === 'key') {
      const active = app.container.querySelector('[role="gridcell"][tabindex="0"]') as HTMLButtonElement | null
      if (!active) throw new Error('no focused cell')
      await app.act(() => {
        active.focus()
        active.dispatchEvent(new KeyboardEvent('keydown', { key: action.key, bubbles: true, cancelable: true }))
      })
    } else {
      const groupLabel = action.kind === 'filterGroup' ? 'Filter by university' : 'Filter by event type'
      const group = app.container.querySelector(`[role="group"][aria-label="${groupLabel}"]`)
      const button = Array.from(group?.querySelectorAll('button') ?? []).find((b) => text(b) === action.value) as HTMLButtonElement | undefined
      if (!button) throw new Error('missing chip ' + action.value)
      await app.act(() => { button.click() })
    }
    return readSnap(app.container)
  },
  observe: (app) => readSnap(app.container),
  close: async (app) => {
    const libs = await setup()
    await libs.React.act(async () => { app.root.unmount() })
    app.container.remove()
  },
})

export default test<{ ui: UiAction }, { selected: Core | null; prevDate: string | null }, { m: typeof monthHost }>({
  id: 'month-model',
  maxSteps: 10,
  hosts: { m: monthHost },
  state: () => ({ selected: null, prevDate: null }),
  choices(w): Choice<{ ui: UiAction }>[] {
    const s = w.snapshots.m as Snap
    const out: Choice<{ ui: UiAction }>[] = []
    for (const index of [0, 10, 20, 34]) if (index < s.cellCount) out.push(choice({ ui: { kind: 'select', index } }, index === 10 ? 2 : 1))
    out.push(
      choice({ ui: { kind: 'prev' } }),
      choice({ ui: { kind: 'next' } }),
    )
    if (!s.todayDisabled) out.push(choice({ ui: { kind: 'today' } }))
    if (!s.milestoneDisabled) out.push(choice({ ui: { kind: 'milestone' } }, 2))
    if (s.selectedDate !== null) for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'] as const) out.push(choice({ ui: { kind: 'key', key } }, key === 'ArrowRight' || key === 'ArrowDown' ? 2 : 1))
    for (const value of s.groups) if (value !== s.groupPressed) out.push(choice({ ui: { kind: 'filterGroup', value } }))
    for (const value of s.kinds) if (value !== s.kindPressed) out.push(choice({ ui: { kind: 'filterKind', value } }))
    return out
  },
  act(w, action) {
    const s = w.snapshots.m as Snap
    w.state.selected = s.selectedDate ? { date: s.selectedDate, titles: s.detailsTitles } : null
    w.state.prevDate = s.selectedDate
    w.hosts.m.send(action.ui)
  },
  reply(w, sent, reply) {
    const a = sent.action as UiAction
    const s = reply as Snap
    const prev = w.state.selected
    if (a.kind === 'prev' || a.kind === 'next') {
      expect(s.selectedDate, 'nav-clears-selection').toEqual(null)
      expect(s.detailsTitles, 'nav-clears-details').toEqual([])
    } else if (a.kind === 'today') {
      expect(s.selectedDate, 'today-selects-today').toEqual('2026-12-24')
    } else if (a.kind === 'milestone') {
      expect(s.selectedDate !== null, 'milestone-selects-date').toEqual(true)
      expect(s.detailsTitles.length > 0, 'milestone-has-events').toEqual(true)
    } else if (a.kind === 'select') {
      expect(s.selectedDate, 'select-matches-cell').toEqual(addDaysIso(s.firstDate, a.index))
    } else if (a.kind === 'key') {
      const prev = w.state.prevDate
      let expected: string | null = null
      if (prev) {
        const [y, m, d] = prev.split('-').map(Number)
        const day = new Date(Date.UTC(y, m - 1, d))
        const weekday = (day.getUTCDay() + 6) % 7
        const delta: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday }
        expected = addDaysIso(prev, delta[a.key])
      }
      expect(s.selectedDate, `key-moves-selection ${a.key} from ${prev}`).toEqual(expected)
      expect(s.focusedDate, 'key-focus-follows').toEqual(expected)
    } else if (a.kind === 'filterGroup' || a.kind === 'filterKind') {
      expect(s.selectedDate, 'filter-keeps-date').toEqual(prev?.date ?? null)
    }
  },
  check(w) {
    const s = w.snapshots.m as Snap
    expect(s.gridLabel, 'grid-label-matches-month').toEqual(s.month)
    expect(s.groups.includes(s.groupPressed), 'group-pressed').toEqual(true)
    expect(s.kinds.includes(s.kindPressed), 'kind-pressed').toEqual(true)
    for (const title of s.detailsTitles) {
      if (s.groupPressed !== 'All') expect(eventGroup({ title }), `details-group-filter ${title}`).toEqual(s.groupPressed)
      if (s.kindPressed !== 'All') expect(KIND_LABELS[eventKind({ title })], `details-kind-filter ${title}`).toEqual(s.kindPressed)
    }
    if (s.selectedDate === null) {
      expect(s.detailsTitles, 'no-selection-no-details').toEqual([])
      expect(s.detailsText.includes('Choose a day') || s.detailsText.includes('Select a day'), 'no-selection-empty').toEqual(true)
    } else {
      const match = /, (\d+) events?: (.*)$/.exec(s.selectedLabel)
      const noEvents = /, no events$/.test(s.selectedLabel)
      if (noEvents) expect(s.detailsTitles, 'empty-day-details').toEqual([])
      else {
        expect(match !== null, `cell-label-has-count ${s.selectedLabel}`).toEqual(true)
        const count = Number(match![1])
        expect(s.detailsTitles.length, 'details-count-matches-cell').toEqual(count)
        expect(s.detailsText.includes(`${count} event${count === 1 ? '' : 's'}`), 'details-heading-count').toEqual(true)
      }
    }
  },
})
