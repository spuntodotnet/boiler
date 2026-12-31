// The state of client-side navigation, shared by the browser entry (which
// writes it) and `useNavigation()` (which reads it). Mirrored on <html> as
// `data-navigating`, for CSS alone. And the address, for `useLocation()`.
import { createContext } from 'react'

export type NavigationState = {
  /** a navigation is under way: the next page is being fetched or rendered */
  pending: boolean
  /** where it goes, while pending */
  url: string | null
  /** while pending: only the query changes (a filter, a sort), or the page is fetched again */
  samePath?: boolean
  /** while pending: back or forward, to a page that shows where it was left */
  restore?: boolean
  /** while pending: the number of the page on its way (`PageNumber`) */
  page?: number
}

/** The number of the page React draws: each fetched page has the next one. `<Loading>` compares it with the one awaited. */
export const PageNumber = createContext(0)

const IDLE: NavigationState = { pending: false, url: null }
let state = IDLE
const listeners = new Set<() => void>()

function set(next: NavigationState) {
  state = next
  if (typeof document !== 'undefined') {
    if (next.pending) document.documentElement.setAttribute('data-navigating', '')
    else document.documentElement.removeAttribute('data-navigating')
  }
  for (const listener of listeners) listener()
}

/** A path of `boiler({ reload })`, or under one: not this app's, loaded for real. */
export const reloads = (pathname: string) =>
  __BOILER_RELOAD__.some((p) => pathname === p || pathname.startsWith(`${p}/`))

export const navigationStarted = (next: Omit<NavigationState, 'pending'>) => set({ pending: true, ...next })
export const navigationEnded = () => state.pending && set(IDLE)

export const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const snapshot = () => state
export const serverSnapshot = () => IDLE

// How the browser entry fetches the current page again (`refresh()`): set
// once hydrated. Before that, and on the server, there is nothing to refresh.
let refresher: (() => Promise<void>) | undefined
export const setRefresher = (fetchPage: () => Promise<void>) => {
  refresher = fetchPage
}
export const refreshPage = () => refresher?.() ?? Promise.resolve()

// The address bar, for `useLocation()`: it changes with a navigation, a shallow
// one (`navigate(href, { shallow: true })`: the page isn't fetched again) and
// back/forward. While the server renders a page, its address (entry.ssr.tsx).
export const ServerLocation = createContext('/')
const locationListeners = new Set<() => void>()
export const locationChanged = () => {
  for (const listener of locationListeners) listener()
}
export const subscribeLocation = (listener: () => void) => {
  locationListeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    locationListeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

/**
 * A history entry made by a shallow navigation says which page is on screen
 * under it: the address the page was fetched for. Back/forward to an entry of
 * the same page fetches nothing.
 */
export type ShallowState = { boiler: { page: string } }
export const pageOf = (state: unknown): string | undefined =>
  (state as Partial<ShallowState> | null)?.boiler?.page
let page = ''
export const pageOnScreen = () => page
export const setPageOnScreen = (key: string) => {
  page = key
}
