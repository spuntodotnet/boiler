'use client'
// @spunto/boiler/loading: what shows between a click and the next page.
import { type ReactNode, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { useNavigation } from './navigation.js'
import { PageNumber } from './runtime/navigation-store.js'

export type LoadingProps = {
  /** the page, in your layout: `props.children` */
  children?: ReactNode
  /** shown in its place while the next one is on its way: a skeleton */
  fallback: ReactNode
  /**
   * A skeleton of its own for some addresses: by path (`/listings`), or by what it starts with (`/listings/*`). The
   * longest match wins; `fallback` is for the rest.
   */
  fallbacks?: Record<string, ReactNode>
  /** how long the page on screen is given to be replaced before the skeleton shows, in milliseconds: 80 by default */
  delay?: number
}

/** The skeleton of a path: its own, else the longest `/prefix/*`, else `undefined`. */
export function fallbackOf(fallbacks: Record<string, ReactNode>, pathname: string): ReactNode {
  if (Object.hasOwn(fallbacks, pathname)) return fallbacks[pathname]
  const prefix = Object.keys(fallbacks)
    .filter((k) => k.endsWith('/*') && pathname.startsWith(k.slice(0, -1)))
    .sort((a, b) => b.length - a.length)[0]
  return prefix && fallbacks[prefix]
}

/**
 * Around the page, in your layout: a click shows the next page's skeleton at once, from its top, rather than leaving
 * the old page still until the server has answered. Only for another path: a change of query (a filter, a sort) keeps
 * the page on screen, as before. What the layout draws around it stays.
 */
export function Loading({ children, fallback, fallbacks, delay = 80 }: LoadingProps) {
  const { pending, url, page = 0, samePath, restore } = useNavigation()
  // The number of the page React is drawing: the next page and the end of its skeleton are one and the same commit.
  const drawn = useContext(PageNumber)
  const waiting = pending && !samePath && page !== drawn
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setLate(true), delay)
    return () => {
      clearTimeout(timer)
      setLate(false)
    }
  }, [waiting, delay])
  const shown = waiting && late
  useLayoutEffect(() => {
    // back and forward: Boiler puts the page where it was left, once it is there
    if (shown && !restore) window.scrollTo(0, 0)
  }, [shown, restore])
  const own = shown && fallbacks ? fallbackOf(fallbacks, new URL(url!).pathname) : undefined
  return (
    <>
      <div style={{ display: shown ? 'none' : 'contents' }}>{children}</div>
      {shown && (own === undefined ? fallback : own)}
    </>
  )
}
