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

let win: Window
let root: Root
let host: ReturnType<Window['document']['createElement']>
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
const dom = <T>(value: unknown) => value as unknown as T
const fire = (el: ReturnType<Window['document']['createElement']>, type: string) =>
  act(() => el.dispatchEvent(dom<Parameters<typeof el.dispatchEvent>[0]>(new win.Event(type, {bubbles: true}))))

beforeEach(() => {
  win = new Window()
  Object.assign(globalThis, {
    window: win, document: win.document,
    HTMLElement: win.HTMLElement, Node: win.Node, Event: win.Event,
    IS_REACT_ACT_ENVIRONMENT: true
  })
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: win.navigator})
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

function render(saveData: boolean, prefetch?: false) {
  Object.defineProperty(win.navigator, 'connection', {
    configurable: true,
    value: {saveData, effectiveType: '2g'}
  })
  const onMouseEnter = vi.fn()
  const onFocus = vi.fn()
  const onTouchStart = vi.fn()
  act(() => root.render(createElement(AdaptiveLink, {
    href: '/compare', prefetch, onMouseEnter, onFocus, onTouchStart
  }, 'Compare')))
  return {anchor: host.querySelector('a')!, onMouseEnter, onFocus, onTouchStart}
}

it('gates only explicit saveData and restores default prefetch on intent', () => {
  const {anchor, onMouseEnter} = render(true)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(anchor, 'mouseover')
  expect(prefetchProps.at(-1)).toBeUndefined()
  expect(onMouseEnter).toHaveBeenCalledOnce()
})

it('restores prefetch on focus while calling the supplied handler', () => {
  const {anchor, onFocus} = render(true)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(anchor, 'focusin')
  expect(prefetchProps.at(-1)).toBeUndefined()
  expect(onFocus).toHaveBeenCalledOnce()
})

it('restores prefetch on touchstart while calling the supplied handler', () => {
  const {anchor, onTouchStart} = render(true)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(anchor, 'touchstart')
  expect(prefetchProps.at(-1)).toBeUndefined()
  expect(onTouchStart).toHaveBeenCalledOnce()
})

it('keeps default prefetch on slow effectiveType without saveData', () => {
  render(false)
  expect(prefetchProps.at(-1)).toBeUndefined()
  const {anchor} = render(false)
  fire(anchor, 'mouseover')
  expect(prefetchProps.at(-1)).toBeUndefined()
})

it('respects an explicit prefetch={false}', () => {
  const {anchor} = render(true, false)
  expect(prefetchProps.at(-1)).toBe(false)
  fire(anchor, 'mouseover')
  expect(prefetchProps.at(-1)).toBe(false)
})
