// @spunto/boiler/navigation: for client components ('use client').
import { useSyncExternalStore } from 'react'
import { type NavigationState, refreshPage, reloads, serverSnapshot, snapshot, subscribe } from './runtime/navigation-store.js'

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
 */
export function navigate(href: string, options: { replace?: boolean } = {}) {
  const url = new URL(href, window.location.href)
  if (url.origin !== window.location.origin || reloads(url.pathname)) {
    window.location.assign(url)
    return
  }
  if (options.replace) window.history.replaceState(null, '', url)
  else window.history.pushState(null, '', url)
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
