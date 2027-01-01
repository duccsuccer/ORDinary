import {act, createElement, type ReactNode} from 'react'
import {createRoot, type Root} from 'react-dom/client'
import {Window} from 'happy-dom'
import {afterEach, beforeEach, expect, it, vi} from 'vitest'

const prefetchProps: unknown[] = []
vi.mock('next/link', () => ({
  default: (props: Record<string, unknown>) => {
    prefetchProps.push(props.prefetch)
    const {prefetch: _prefetch, children, ...rest} = props
    return createElement('a', rest, children as ReactNode)
  }
}))

import AdaptiveLink from './AdaptiveLink'
import DataSaverBanner, {setDataSaver} from './DataSaver'

let win: Window
let root: Root
let host: ReturnType<Window['document']['createElement']>
const KEY = 'ord-data-saver'
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
const dom = <T>(value: unknown) => value as unknown as T
const fire = (el: Element, type: string) =>
  act(() => el.dispatchEvent(dom<Event>(new win.Event(type, {bubbles: true}))))

beforeEach(() => {
  win = new Window()
  Object.assign(globalThis, {
    window: win, document: win.document, localStorage: win.localStorage,
    HTMLElement: win.HTMLElement, Node: win.Node, Event: win.Event,
    IS_REACT_ACT_ENVIRONMENT: true
  })
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: win.navigator})
  win.localStorage.clear()
  setDataSaver(false)
  host = win.document.createElement('div')
  win.document.body.appendChild(host)
  root = createRoot(dom<Element>(host))
  prefetchProps.length = 0
})

afterEach(() => {
  act(() => root.unmount())
  win.close()
  if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator)
})

function render(saveData: boolean, optIn = false, prefetch?: false) {
  Object.defineProperty(win.navigator, 'connection', {
    configurable: true,
    value: {saveData, effectiveType: '2g'}
  })
  if (optIn) setDataSaver(true)
  const onMouseEnter = vi.fn()
  const onFocus = vi.fn()
  const onTouchStart = vi.fn()
  act(() => root.render(createElement('div', null,
    createElement(DataSaverBanner),
    createElement(AdaptiveLink, {
      href: '/compare', prefetch, onMouseEnter, onFocus, onTouchStart
    }, 'Compare')
  )))
  return {
    anchor: dom<HTMLAnchorElement>(host.querySelector('a')!),
    checkbox: dom<HTMLInputElement | null>(host.querySelector('input[type="checkbox"]')),
    onMouseEnter, onFocus, onTouchStart
  }
}

function toggle(checkbox: HTMLInputElement, next: boolean) {
  const input = dom<{checked: boolean; click(): void}>(checkbox)
  if (input.checked !== next) act(() => input.click())
}

it('preserves normal prefetch by default even with saveData', () => {
  const {checkbox} = render(true)
  expect(checkbox).not.toBeNull()
  expect(prefetchProps.at(-1)).toBeUndefined()
})

it('gates prefetch only after explicit opt-in and persists it', () => {
  const {anchor, checkbox} = render(true)
  toggle(checkbox!, true)
  expect(prefetchProps.at(-1)).toBe(false)
  expect(win.localStorage.getItem(KEY)).toBe('1')
  const reread = render(true)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(reread.anchor, 'mouseover')
  expect(prefetchProps.at(-1)).toBeUndefined()
  expect(reread.onMouseEnter).toHaveBeenCalledOnce()
})

it('restores prefetch on focus while calling the supplied handler', () => {
  const {anchor, checkbox, onFocus} = render(true)
  toggle(checkbox!, true)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(anchor, 'focusin')
  expect(prefetchProps.at(-1)).toBeUndefined()
  expect(onFocus).toHaveBeenCalledOnce()
})

it('restores prefetch on touchstart while calling the supplied handler', () => {
  const {anchor, onTouchStart} = render(true, true)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(anchor, 'touchstart')
  expect(prefetchProps.at(-1)).toBeUndefined()
  expect(onTouchStart).toHaveBeenCalledOnce()
})

it('is reversible without reload', () => {
  const {checkbox} = render(true, true)
  expect(prefetchProps.at(-1)).toBe(false)
  toggle(checkbox!, false)
  expect(prefetchProps.at(-1)).toBeUndefined()
  expect(win.localStorage.getItem(KEY)).toBe('0')
})

it('keeps default prefetch and hides control on slow effectiveType without saveData', () => {
  const {checkbox, anchor} = render(false)
  expect(checkbox).toBeNull()
  expect(prefetchProps.at(-1)).toBeUndefined()
  fire(anchor, 'mouseover')
  expect(prefetchProps.at(-1)).toBeUndefined()
})

it('respects an explicit prefetch={false}', () => {
  const {anchor, checkbox} = render(true, false, false)
  toggle(checkbox!, true)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(anchor, 'mouseover')
  expect(prefetchProps.at(-1)).toBe(false)
})
