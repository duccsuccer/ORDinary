'use client'

import Link from 'next/link'
import {useState, type ComponentProps} from 'react'
import {useDataSaver} from './DataSaver'

type Props = ComponentProps<typeof Link>

// App-router Link skips hover/touch prefetch when prefetch={false}, so restore
// default prefetch on intent (per Next's HoverPrefetchLink guide).
export default function AdaptiveLink({
  prefetch, onMouseEnter, onFocus, onTouchStart, ...props
}: Props) {
  const dataSaver = useDataSaver()
  const [intent, setIntent] = useState(false)
  const activate = () => {
    if (dataSaver && prefetch !== false) setIntent(true)
  }
  return <Link
    {...props}
    prefetch={prefetch === false || !dataSaver || intent ? prefetch : false}
    onMouseEnter={e => {activate(); onMouseEnter?.(e)}}
    onFocus={e => {activate(); onFocus?.(e)}}
    onTouchStart={e => {activate(); onTouchStart?.(e)}}
  />
}
