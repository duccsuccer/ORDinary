import { choice, expect, host, test, type Choice } from '@anomaly/tear/mbt'
import { Window } from 'happy-dom'

type UiAction =
  | { kind: 'continue' }
  | { kind: 'primary' }
  | { kind: 'edit' }
  | { kind: 'cancelEdit' }
  | { kind: 'fields'; text: string }
  | { kind: 'intakeYear'; index: number }
  | { kind: 'qualification'; value: string }
  | { kind: 'school'; index: number }
  | { kind: 'clearSchools' }
  | { kind: 'selectAll' }
  | { kind: 'tab'; value: 'overview' | 'progress' | 'share' }
  | { kind: 'createShare' }
  | { kind: 'resetStart' }
  | { kind: 'resetConfirm' }
  | { kind: 'dismissNotice' }

type Stored = { onboarded: boolean; step: number; answers: { qualification: string; schools: string[]; fields: string; intakeYear: number }; progress: unknown }
type Snap = {
  view: 'onboarding' | 'plan'
  step: number | null
  heading: string
  qualification: string
  schools: string[]
  fields: string
  intakeYears: number[]
  intakeYear: number | null
  ordUnknown: boolean
  primaryLabel: string
  primaryDisabled: boolean
  cancelEditVisible: boolean
  resetConfirmationVisible: boolean
  tab: string
  shareUrl: string
  shareChanged: boolean
  notice: string
  stored: Stored | null
}
type App = {
  container: HTMLElement
  root: { unmount(): void }
  win: Window
  act: (run: () => void | Promise<void>) => Promise<void>
}

let initialized: Promise<{ React: typeof import('react'); createRoot: typeof import('react-dom/client').createRoot; Workspace: typeof import('../../app/workspace/Workspace').default }> | null = null

function setup() {
  if (initialized) return initialized
  initialized = (async () => {
    const win = new Window({ url: 'http://localhost/plan' })
    const g = globalThis as Record<string, unknown>
    for (const key of ['document', 'navigator', 'HTMLElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'Element', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'CustomEvent', 'MutationObserver', 'DOMParser']) {
      g[key] = (win as unknown as Record<string, unknown>)[key]
    }
    g.window = win
    g.getComputedStyle = win.getComputedStyle.bind(win)
    g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0) as unknown as number
    g.cancelAnimationFrame = (id: number) => clearTimeout(id)
    g.localStorage = win.localStorage
    g.innerHeight = 900
    g.innerWidth = 1200
    g.scrollY = 0
    g.scrollX = 0
    win.scrollTo = (() => {}) as never
    ;(win as unknown as { confirm: (message: string) => boolean }).confirm = () => true
    g.IS_REACT_ACT_ENVIRONMENT = true
    const React = await import('react')
    const { createRoot } = await import('react-dom/client')
    const { default: Workspace } = await import('../../app/workspace/Workspace')
    return { React, createRoot, Workspace }
  })()
  return initialized
}

function text(el: Element | null | undefined) {
  return (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function readSnap(app: App): Snap {
  const c = app.container
  const skipOnboarding = !c.querySelector('#qualification') && !c.querySelector('#intakeYear') && c.querySelector('form')
  const h1 = c.querySelector('h1')
  const heading = text(h1)
  const stepText = Array.from(c.querySelectorAll('p')).map(text).find((t) => /^Step [12] of 2$/.test(t))
  const step = stepText ? Number(stepText[5]) : null
  const view: Snap['view'] = stepText ? 'onboarding' : 'plan'
  const qualSelect = c.querySelector('#qualification') as HTMLSelectElement | null
  const intakeSelect = c.querySelector('#intakeYear') as HTMLSelectElement | null
  const intakeYears = intakeSelect ? Array.from(intakeSelect.options).map((o) => Number(o.value)) : []
  const schoolFieldset = Array.from(c.querySelectorAll('fieldset')).find((f) => text(f.querySelector('legend')).startsWith('Interested universities'))
  const schoolInputs = Array.from(schoolFieldset?.querySelectorAll('input[type="checkbox"]') ?? []) as HTMLInputElement[]
  const schools = schoolInputs.map((input) => text(input.closest('label')?.querySelector('span span'))).filter(Boolean)
  const checkedSchools = schoolInputs.map((input, i) => (input.checked ? schools[i] : null)).filter((x): x is string => x !== null)
  const unknownBox = Array.from(c.querySelectorAll('label')).find((label) => text(label).includes('ORD date yet') || text(label).includes('exact ORD date'))
  const unknownInput = unknownBox?.querySelector('input[type="checkbox"]') as HTMLInputElement | null
  const buttonByText = (names: string[]) => Array.from(c.querySelectorAll('button')).find((b) => names.includes(text(b))) as HTMLButtonElement | undefined
  const primary = buttonByText(['Continue', 'See my plan', 'Save and view plan', 'Save and view plan'])
  let stored: Stored | null = null
  try {
    const raw = app.win.localStorage.getItem('ordinary.plan.v1')
    if (raw) stored = JSON.parse(raw) as Stored
  } catch { stored = null }
  const dismiss = c.querySelector('button[aria-label="Dismiss message"]')
  const notice = dismiss ? text(dismiss.closest('[role="status"]')) : ''
  return {
    view,
    step,
    heading,
    qualification: qualSelect?.value ?? '',
    schools: checkedSchools,
    fields: (c.querySelector('#fields') as HTMLInputElement | null)?.value ?? '',
    intakeYears,
    intakeYear: intakeSelect ? Number(intakeSelect.value) : null,
    ordUnknown: unknownInput?.checked ?? false,
    primaryLabel: text(primary),
    primaryDisabled: primary?.disabled ?? false,
    cancelEditVisible: Boolean(buttonByText(['Back to my plan'])),
    resetConfirmationVisible: Boolean(buttonByText(['Yes, clear everything'])),
    tab: Array.from(c.querySelectorAll('button[aria-current="page"]')).map(text)[0] ?? '',
    shareUrl: (c.querySelector('#share-url') as HTMLInputElement | null)?.value ?? '',
    shareChanged: text(c).includes('Your shortlist changed since that link was made.'),
    notice,
    stored,
  }
}

function fieldsetInputs(app: App) {
  const fs = Array.from(app.container.querySelectorAll('fieldset')).find((f) => text(f.querySelector('legend')).startsWith('Interested universities'))
  return Array.from(fs?.querySelectorAll('input[type="checkbox"]') ?? []) as HTMLInputElement[]
}

const ws = host<App, UiAction, Snap, Snap>({
  open: async () => {
    const libs = await setup()
    const win = globalThis.window as unknown as Window
    win.localStorage.clear()
    try { win.history.replaceState(null, '', '/plan') } catch { /* happy-dom fallback */ }
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = libs.createRoot(container)
    const app: App = { container, root, win, act: async (run) => { await libs.React.act(async () => { await run(); await Promise.resolve() }) } }
    await app.act(() => {
      root.render(libs.React.createElement(libs.Workspace))
      return new Promise<void>((resolve) => queueMicrotask(() => queueMicrotask(() => resolve())))
    })
    return app
  },
  act: async (app, action) => {
    const buttons = () => Array.from(app.container.querySelectorAll('button')) as HTMLButtonElement[]
    const buttonByText = (names: string[]) => buttons().find((b) => names.includes(text(b)))
    if (action.kind === 'continue') {
      const button = buttonByText(['Continue'])
      if (!button || button.disabled) throw new Error('Continue unavailable')
      await app.act(() => { button.click() })
    } else if (action.kind === 'primary') {
      const button = buttonByText(['See my plan', 'Save and view plan'])
      if (!button || button.disabled) throw new Error('Primary unavailable')
      await app.act(() => { button.click() })
    } else if (action.kind === 'cancelEdit') {
      const button = buttonByText(['Back to my plan'])
      if (!button) throw new Error('Cancel edit unavailable')
      await app.act(() => { button.click() })
    } else if (action.kind === 'edit') {
      const button = buttonByText(['Edit answers'])
      if (!button) throw new Error('Edit unavailable')
      await app.act(() => { button.click() })
    } else if (action.kind === 'fields') {
      const input = app.container.querySelector('#fields') as HTMLInputElement
      await app.act(() => {
        input.focus()
        Object.getOwnPropertyDescriptor(app.win.HTMLInputElement.prototype, 'value')!.set!.call(input, action.text)
        input.dispatchEvent(new app.win.Event('input', { bubbles: true }) as unknown as Event)
      })
    } else if (action.kind === 'intakeYear') {
      const select = app.container.querySelector('#intakeYear') as HTMLSelectElement
      await app.act(() => {
        select.selectedIndex = action.index
        select.dispatchEvent(new app.win.Event('change', { bubbles: true }) as unknown as Event)
      })
    } else if (action.kind === 'qualification') {
      const select = app.container.querySelector('#qualification') as HTMLSelectElement
      await app.act(() => {
        select.value = action.value
        select.dispatchEvent(new app.win.Event('change', { bubbles: true }) as unknown as Event)
      })
    } else if (action.kind === 'school') {
      const input = fieldsetInputs(app)[action.index]
      if (!input) throw new Error('school missing ' + action.index)
      await app.act(() => { input.click() })
    } else if (action.kind === 'clearSchools' || action.kind === 'selectAll') {
      const button = buttonByText([action.kind === 'clearSchools' ? 'Clear' : 'Select all'])
      if (!button || button.disabled) throw new Error('school bulk action unavailable')
      await app.act(() => { button.click() })
    } else if (action.kind === 'tab') {
      const label = action.value === 'overview' ? 'Overview' : action.value === 'progress' ? 'Progress' : 'Share & data'
      const button = buttonByText([label])
      if (!button) throw new Error('tab missing ' + label)
      await app.act(() => { button.click() })
    } else if (action.kind === 'createShare') {
      const button = buttons().find((b) => text(b) === 'Create share link' || text(b) === 'Create new link')
      if (!button || button.disabled) throw new Error('share create unavailable')
      await app.act(() => { button.click(); return Promise.resolve() })
      await app.act(() => Promise.resolve())
    } else if (action.kind === 'resetStart') {
      const button = buttonByText(['Reset all local data'])
      if (!button) throw new Error('reset start unavailable')
      await app.act(() => { button.click() })
    } else if (action.kind === 'resetConfirm') {
      const button = buttonByText(['Yes, clear everything'])
      if (!button) throw new Error('reset confirm unavailable')
      await app.act(() => { button.click() })
    } else {
      const button = app.container.querySelector('button[aria-label="Dismiss message"]') as HTMLButtonElement | null
      if (!button) throw new Error('notice dismiss unavailable')
      await app.act(() => { button.click() })
    }
    await app.act(() => new Promise<void>((resolve) => queueMicrotask(() => resolve())))
    return readSnap(app)
  },
  observe: (app) => readSnap(app),
  close: async (app) => {
    const libs = await setup()
    await libs.React.act(async () => { app.root.unmount() })
    app.container.remove()
  },
})

export default test<{ ui: UiAction }, { beforeEdit: Stored | null }, { w: typeof ws }>({
  id: 'workspace-model',
  maxSteps: 10,
  hosts: { w: ws },
  state: () => ({ beforeEdit: null }),
  choices(w): Choice<{ ui: UiAction }>[] {
    const s = w.snapshots.w as Snap
    const out: Choice<{ ui: UiAction }>[] = []
    if (s.view === 'onboarding') {
      if (s.step === 2 && !s.primaryDisabled) out.push(choice({ ui: { kind: 'primary' } }, 2))
      if (s.step === 1 && !s.primaryDisabled) out.push(choice({ ui: { kind: 'continue' } }, 2))
      if (s.cancelEditVisible) out.push(choice({ ui: { kind: 'cancelEdit' } }, 2))
      if (s.step === 2) {
        if (s.schools.length > 0) out.push(choice({ ui: { kind: 'clearSchools' } }))
        if (s.schools.length < 6) out.push(choice({ ui: { kind: 'selectAll' } }))
        for (const idx of [0, 1]) out.push(choice({ ui: { kind: 'school', index: idx } }, 2))
        const target = s.intakeYears.find((y) => y !== s.intakeYear)
        if (target !== undefined) out.push(choice({ ui: { kind: 'intakeYear', index: s.intakeYears.indexOf(target) } }))
        out.push(choice({ ui: { kind: 'fields', text: s.fields === 'Computing' ? 'Engineering' : 'Computing' } }, 2))
      }
      if (s.step === 1) {
        for (const value of ['Polytechnic Diploma', 'A-Level', 'IB']) if (value !== s.qualification) out.push(choice({ ui: { kind: 'qualification', value } }))
      }
    } else {
      out.push(choice({ ui: { kind: 'edit' } }, 2))
      for (const value of ['overview', 'progress', 'share'] as const) out.push(choice({ ui: { kind: 'tab', value } }))
      if (s.tab === 'Share & data') {
        if (!s.shareUrl) out.push(choice({ ui: { kind: 'createShare' } }, 2))
        if (s.resetConfirmationVisible) out.push(choice({ ui: { kind: 'resetConfirm' } }))
        else out.push(choice({ ui: { kind: 'resetStart' } }))
      }
    }
    if (s.notice) out.push(choice({ ui: { kind: 'dismissNotice' } }))
    return out
  },
  act(w, action) {
    const s = w.snapshots.w as Snap
    if (action.ui.kind === 'edit') w.state.beforeEdit = s.stored ? structuredClone(s.stored) : null
    w.hosts.w.send(action.ui)
  },
  reply(w, sent, reply) {
    const a = sent.action as UiAction
    const s = reply as Snap
    if (a.kind === 'continue') {
      expect(s.step, 'continue-step').toEqual(2)
    } else if (a.kind === 'primary') {
      expect(s.view, 'primary-views-plan').toEqual('plan')
      expect(s.stored?.onboarded, 'plan-saved').toEqual(true)
    } else if (a.kind === 'cancelEdit') {
      expect(s.view, 'cancel-back-to-plan').toEqual('plan')
      expect(s.stored, 'cancel-keeps-plan').toEqual(w.state.beforeEdit)
    } else if (a.kind === 'clearSchools') {
      expect(s.schools, 'schools-cleared').toEqual([])
      expect(s.primaryDisabled, 'no-school-blocks').toEqual(true)
    } else if (a.kind === 'selectAll') {
      expect(s.schools.length, 'all-schools').toEqual(6)
      expect(s.primaryDisabled, 'schools-allow-submit').toEqual(false)
    } else if (a.kind === 'createShare') {
      expect(/#share=[A-Za-z0-9_-]+$/.test(s.shareUrl), `share-link-created ${s.shareUrl}`).toEqual(true)
    } else if (a.kind === 'resetStart') {
      expect(s.resetConfirmationVisible, 'reset-requires-confirmation').toEqual(true)
      expect(s.stored?.onboarded, 'reset-preserves-plan-until-confirmed').toEqual(true)
    } else if (a.kind === 'resetConfirm') {
      expect(s.view, 'reset-onboarding').toEqual('onboarding')
      expect(s.stored, 'reset-clears-storage').toEqual(null)
    } else if (a.kind === 'dismissNotice') {
      expect(s.notice, 'notice-dismissed').toEqual('')
    }
  },
  check(w) {
    const s = w.snapshots.w as Snap
    if (s.view === 'onboarding') {
      expect(s.step === 1 || s.step === 2, 'onboarding-step').toEqual(true)
      expect(s.heading.length > 0, 'onboarding-heading').toEqual(true)
    } else {
      expect(s.heading, 'plan-heading').toEqual('Your university plan')
      expect(s.stored?.onboarded, 'plan-persisted').toEqual(true)
    }
    if (s.tab) expect(['overview', 'progress', 'share'].some((t) => s.tab.toLowerCase().includes(t) || (t === 'share' && s.tab.includes('Share'))), 'tab-valid').toEqual(true)
  },
})
