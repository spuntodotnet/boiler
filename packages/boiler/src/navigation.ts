// @spunto/boiler/navigation: for client components ('use client').
import { useContext, useMemo, useSyncExternalStore } from 'react'
import {
  type NavigationState, pageOnScreen, refreshPage, reloads, ServerLocation, serverSnapshot, type ShallowState, snapshot, subscribe,
  subscribeLocation,
} from './runtime/navigation-store.js'

export type { NavigationState }

/**
 * Whether a client-side navigation is under way, and where to: for a progress
 * bar, a spinner, a dimmed page. `{ pending: false }` on the server.
 */
export function useNavigation(): NavigationState {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot)
}

const noSubscription = () => () => {}

/**
 * Whether this component is hydrated: `false` on the server and while React
 * hydrates it, `true` from then on (and at once in a component mounted after).
 * Before, its handlers aren't attached: a button can say so
 * (`disabled={!hydrated}`) rather than do nothing when clicked. `<html
 * data-hydrated>` says it for the whole page, for CSS alone.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
}

/**
 * Goes to `href` like a click on a link: the page's RSC payload is fetched and
 * swapped in, the top of the page (or its #hash) is shown. Another origin, or
 * a path of `boiler({ reload })`: a normal page load. `replace` replaces
 * the current history entry instead of adding one.
 *
 * `shallow`: only the address changes — the page isn't fetched again, the
 * scroll stays. For what only client components read (an open panel, a selected
 * row, a tab drawn in the browser): they see it with `useLocation()` or
 * `useSearchParams()`. Back and forward between such entries fetch nothing
 * either; a reload, or a link to the address, renders it on the server.
 */
export function navigate(href: string, options: { replace?: boolean; shallow?: boolean } = {}) {
  const url = new URL(href, window.location.href)
  if (url.origin !== window.location.origin || reloads(url.pathname)) {
    window.location.assign(url)
    return
  }
  const state: ShallowState | null = options.shallow ? { boiler: { page: pageOnScreen() } } : null
  if (options.replace) window.history.replaceState(state, '', url)
  else window.history.pushState(state, '', url)
}

const browserLocation = () => window.location.pathname + window.location.search + window.location.hash

/**
 * The address, in a client component: `{ pathname, search, hash }`, updated by
 * every navigation, shallow ones and back/forward included. While the server
 * renders the page, the request's (without its #hash, which browsers don't send).
 */
export function useLocation(): { pathname: string; search: string; hash: string } {
  const server = useContext(ServerLocation)
  // the snapshot hydration renders with: the request's address on the server, the same one in the browser (its
  // address bar, without the #hash the server never saw) — not the context, which only the server render provides
  const href = useSyncExternalStore(subscribeLocation, browserLocation, () =>
    typeof window === 'undefined' ? server : window.location.pathname + window.location.search,
  )
  return useMemo(() => {
    const url = new URL(href, 'http://x')
    return { pathname: url.pathname, search: url.search, hash: url.hash }
  }, [href])
}

/** The query of the address (`useLocation().search`), parsed. */
export function useSearchParams(): URLSearchParams {
  const { search } = useLocation()
  return useMemo(() => new URLSearchParams(search), [search])
}



/**
 * Renders the current page again on the server and reconciles it, keeping
 * client state: after a write through your API, or to keep a page up to date.
 * Like a navigation, a newer one wins: a click elsewhere drops a refresh still
 * on its way, and a refresh while a navigation is under way does nothing (the
 * next page is fresh). Resolves once the page is handed to React.
 */
export function refresh(): Promise<void> {
  return refreshPage()
}
