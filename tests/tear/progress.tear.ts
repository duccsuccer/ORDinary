import { choice, expect, host, test, type Choice } from '@anomaly/tear/mbt'
import { Window } from 'happy-dom'

type UiAction =
  | { kind: 'status'; value: string }
  | { kind: 'note'; text: string }
  | { kind: 'add'; label: string }
  | { kind: 'toggle'; label: string }
  | { kind: 'toggleDoc'; index: number }
  | { kind: 'checkAll' }
  | { kind: 'resetDocs' }
  | { kind: 'remove'; label: string }
  | { kind: 'undo' }

type Item = { label: string; done: boolean; custom: boolean }
type Snap = {
  status: string
  notes: string
  items: Item[]
  custom: string[]
  undoDisabled: boolean
  undoLabel: string
  undoHint: string
  alerts: string[]
  active: string
}
type Core = Pick<Snap, 'status' | 'notes' | 'items'>
type App = {
  container: HTMLElement
  root: { unmount(): void }
  act: (run: () => void | Promise<void>) => Promise<void>
}

const STATUSES = ['Interested', 'Preparing', 'Application started', 'Submitted', 'Payment pending', 'Under consideration', 'Interview scheduled', 'Offered', 'Accepted', 'Reserved', 'Rejected', 'Appealing', 'Withdrawn']

let initialized: Promise<{ React: typeof import('react'); createRoot: typeof import('react-dom/client').createRoot; Progress: typeof import('../../app/progress/Progress').default; progressSchema: typeof import('../../app/progress/Progress').progressSchema; schools: ReturnType<typeof import('../../lib/qualifications').schoolsFor> }> | null = null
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
    const { default: Progress, progressSchema } = await import('../../app/progress/Progress')
    const { schoolsFor } = await import('../../lib/qualifications')
    const schools = schoolsFor('Polytechnic Diploma').slice(0, 2)
    return { React, createRoot, Progress, progressSchema, schools }
  })()
  return initialized
}

function text(el: Element | null | undefined) {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function readSnap(container: HTMLElement): Snap {
  const status = (container.querySelector('#progress-status') as HTMLSelectElement | null)?.value ?? ''
  const notes = (container.querySelector('#progress-notes') as HTMLTextAreaElement | null)?.value ?? ''
  const items: Item[] = []
  for (const li of Array.from(container.querySelectorAll('li'))) {
    const checkbox = li.querySelector('input[type="checkbox"]') as HTMLInputElement | null
    if (!checkbox) continue
    const label = text(li.querySelector('label > span > span')) || text(li.querySelector('label'))
    const custom = li.querySelector('button[aria-label^="Remove custom task"]') !== null
    items.push({ label, done: checkbox.checked, custom })
  }
  const buttons = Array.from(container.querySelectorAll('button')) as HTMLButtonElement[]
  const undo = buttons.find((b) => text(b).startsWith('Undo'))
  const nav = container.querySelector('nav[aria-label="Universities"]')
  const activeButton = nav ? Array.from(nav.querySelectorAll('button')).find((b) => b.getAttribute('aria-pressed') === 'true') : null
  const active = text(activeButton?.querySelector('span')) || ''
  return {
    status,
    notes,
    items,
    custom: items.filter((item) => item.custom).map((item) => item.label),
    undoDisabled: undo?.disabled ?? true,
    undoLabel: text(undo) || 'Undo',
    undoHint: text(container.querySelector('[aria-live="polite"]')),
    alerts: Array.from(container.querySelectorAll('[role="alert"]')).map(text),
    active,
  }
}

function core(snap: Snap): Core {
  return { status: snap.status, notes: snap.notes, items: snap.items }
}

function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof win!.HTMLTextAreaElement ? win!.HTMLTextAreaElement.prototype : win!.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
  el.dispatchEvent(new win!.Event('input', { bubbles: true }) as unknown as Event)
}

const progress = host<App, UiAction, Snap, Snap>({
  open: async () => {
    const libs = await setup()
    const container = document.createElement('div')
    document.body.appendChild(container)
    function Harness() {
      const [value, setValue] = libs.React.useState(() => libs.progressSchema.parse({}))
      return libs.React.createElement(libs.Progress, { schools: libs.schools, today: '2027-01-10', value, onChange: setValue })
    }
    const root = libs.createRoot(container)
    await libs.React.act(async () => { root.render(libs.React.createElement(Harness)) })
    return {
      container,
      root,
      act: async (run) => { await libs.React.act(async () => { await run() }) },
    }
  },
  act: async (app, action) => {
    if (action.kind === 'status') {
      const select = app.container.querySelector('#progress-status') as HTMLSelectElement
      await app.act(() => {
        select.value = action.value
        select.dispatchEvent(new win!.Event('change', { bubbles: true }) as unknown as Event)
      })
    } else if (action.kind === 'add') {
      const input = app.container.querySelector('#custom-task-label') as HTMLInputElement
      const label = action.label
      await app.act(() => {
        input.focus()
        setValue(input, label)
      })
      const form = input.closest('form')!
      await app.act(() => {
        form.dispatchEvent(new win!.Event('submit', { bubbles: true, cancelable: true }) as unknown as Event)
      })
    } else if (action.kind === 'note') {
      const notes = app.container.querySelector('#progress-notes') as HTMLTextAreaElement
      await app.act(() => {
        notes.focus()
        setValue(notes, action.text)
        notes.blur()
      })
    } else if (action.kind === 'toggleDoc') {
      const docs = Array.from(app.container.querySelectorAll('li')).filter((li) => li.querySelector('input[type="checkbox"]') && !li.querySelector('button[aria-label^="Remove custom task"]'))
      const checkbox = docs[action.index]?.querySelector('input[type="checkbox"]') as HTMLInputElement | undefined
      if (!checkbox) throw new Error('missing doc ' + action.index)
      await app.act(() => { checkbox.click() })
    } else if (action.kind === 'checkAll' || action.kind === 'resetDocs') {
      const label = action.kind === 'checkAll' ? 'Check all' : 'Reset'
      const button = Array.from(app.container.querySelectorAll('button')).find((b) => text(b) === label) as HTMLButtonElement | undefined
      if (!button || button.disabled) throw new Error('button unavailable ' + label)
      await app.act(() => { button.click() })
    } else if (action.kind === 'toggle') {
      const item = Array.from(app.container.querySelectorAll('li')).find((li) => text(li.querySelector('label > span > span')) === action.label && li.querySelector('button[aria-label^="Remove custom task"]'))
      if (!item) throw new Error('missing custom task ' + action.label)
      const checkbox = item.querySelector('input[type="checkbox"]') as HTMLInputElement
      await app.act(() => { checkbox.click() })
    } else if (action.kind === 'remove') {
      const button = app.container.querySelector(`button[aria-label="Remove custom task ${action.label}"]`) as HTMLButtonElement | null
      if (!button) throw new Error('missing remove button ' + action.label)
      await app.act(() => { button.click() })
    } else {
      const button = Array.from(app.container.querySelectorAll('button')).find((b) => text(b).startsWith('Undo')) as HTMLButtonElement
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

export default test<{ ui: UiAction }, { history: Core[]; expectUndo: Core | null }, { p: typeof progress }>({
  id: 'progress-model',
  maxSteps: 12,
  hosts: { p: progress },
  state: () => ({ history: [], expectUndo: null }),
  choices(w): Choice<{ ui: UiAction }>[] {
    const s = w.snapshots.p as Snap
    const out: Choice<{ ui: UiAction }>[] = []
    for (const value of ['Submitted', 'Reserved', 'Offered']) {
      if (value !== s.status) out.push(choice({ ui: { kind: 'status', value } }, 2))
    }
    const free = ['Alpha', 'Beta'].find((label) => !s.custom.includes(label))
    if (free && s.custom.length < 2) out.push(choice({ ui: { kind: 'add', label: free } }, 2))
    if (s.custom.length > 0) out.push(choice({ ui: { kind: 'toggle', label: s.custom[0] } }, 2))
    if (s.custom.length > 0) out.push(choice({ ui: { kind: 'remove', label: s.custom[0] } }))
    out.push(choice({ ui: { kind: 'note', text: s.notes === 'a' ? 'ab' : 'a' } }))
    const docs = s.items.filter((item) => !item.custom)
    if (docs.length > 0) out.push(choice({ ui: { kind: 'toggleDoc', index: docs.findIndex((item) => !item.done) >= 0 ? docs.findIndex((item) => !item.done) : 0 } }, 2))
    if (docs.some((item) => !item.done)) out.push(choice({ ui: { kind: 'checkAll' } }))
    if (docs.some((item) => item.done)) out.push(choice({ ui: { kind: 'resetDocs' } }))
    if (!s.undoDisabled) out.push(choice({ ui: { kind: 'undo' } }, 3))
    return out
  },
  act(w, a) {
    const s = w.snapshots.p as Snap
    if (a.ui.kind === 'undo') w.state.expectUndo = w.state.history.pop() ?? null
    else w.state.history.push(core(s))
    w.hosts.p.send(a.ui)
  },
  reply(w, sent, reply) {
    const a = sent.action as UiAction
    const s = reply as Snap
    if (a.kind === 'undo' && w.state.expectUndo) {
      expect(core(s), 'undo-restores').toEqual(w.state.expectUndo)
      w.state.expectUndo = null
    }
  },
  check(w) {
    const s = w.snapshots.p as Snap
    expect(STATUSES.includes(s.status), `status-valid ${s.status}`).toEqual(true)
    expect(new Set(s.custom).size, 'custom-labels-unique').toEqual(s.custom.length)
    const n = w.state.history.length
    expect(s.undoDisabled, 'undo-enabled').toEqual(n === 0)
    expect(s.undoHint, 'undo-hint').toEqual(n === 0 ? '' : `${n} change${n === 1 ? '' : 's'} can be undone`)
    if (n === 0) expect(s.undoLabel, 'undo-label').toEqual('Undo')
    else expect(s.undoLabel.startsWith('Undo: '), `undo-label-action ${s.undoLabel}`).toEqual(true)
    expect(s.items.length >= s.custom.length, 'items-include-custom').toEqual(true)
    expect(s.alerts, 'no-alerts').toEqual([])
  },
})
