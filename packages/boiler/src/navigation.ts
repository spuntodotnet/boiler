// @spunto/boiler/navigation: for client components ('use client').
import { useSyncExternalStore } from 'react'
import { type NavigationState, reloads, serverSnapshot, snapshot, subscribe } from './runtime/navigation-store.js'

export type { NavigationState }

/**
 * Whether a client-side navigation is under way, and where to: for a progress
 * bar, a spinner, a dimmed page. `{ pending: false }` on the server.
 */
export function useNavigation(): NavigationState {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot)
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
