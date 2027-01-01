'use client'

import Link from 'next/link'
import {useState, type ComponentProps} from 'react'

type Props = ComponentProps<typeof Link>

function saveDataEnabled() {
  return typeof navigator !== 'undefined' &&
    (navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData === true
}

// App-router Link skips hover/touch prefetch when prefetch={false}, so restore
// default prefetch on intent (per Next's HoverPrefetchLink guide).
export default function AdaptiveLink({
  prefetch, onMouseEnter, onFocus, onTouchStart, ...props
}: Props) {
  const [constrained] = useState(saveDataEnabled)
  const [intent, setIntent] = useState(false)
  const activate = () => {
    if (constrained && prefetch !== false) setIntent(true)
  }
  return <Link
    {...props}
    prefetch={prefetch === false || !constrained || intent ? prefetch : false}
    onMouseEnter={e => {activate(); onMouseEnter?.(e)}}
    onFocus={e => {activate(); onFocus?.(e)}}
    onTouchStart={e => {activate(); onTouchStart?.(e)}}
  />
}
