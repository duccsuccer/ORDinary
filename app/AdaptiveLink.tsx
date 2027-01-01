'use client'

import Link from 'next/link'
import {useState, type ComponentProps} from 'react'

type Props = ComponentProps<typeof Link>

function getConnection() {
  return typeof navigator === 'undefined'
    ? undefined
    : (navigator as Navigator & {
        connection?: {saveData?: boolean; effectiveType?: string}
      }).connection
}

// next/link already prefetches on mouseenter/touchstart even with prefetch={false}.
// Only viewport prefetch and keyboard focus intent need to be gated here.
export default function AdaptiveLink({prefetch, onFocus, ...props}: Props) {
  const [constrained] = useState(() => {
    const c = getConnection()
    return !!c?.saveData || c?.effectiveType === 'slow-2g' || c?.effectiveType === '2g'
  })
  const [focused, setFocused] = useState(false)
  return <Link
    {...props}
    prefetch={constrained && !focused ? false : prefetch}
    onFocus={e => {
      if (constrained) setFocused(true)
      onFocus?.(e)
    }}
  />
}
