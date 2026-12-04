// The state of client-side navigation, shared by the browser entry (which
// writes it) and `useNavigation()` (which reads it). Mirrored on <html> as
// `data-navigating`, for CSS alone.

export type NavigationState = {
  /** a navigation is under way: the next page is being fetched or rendered */
  pending: boolean
  /** where it goes, while pending */
  url: string | null
}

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

export const navigationStarted = (url: string) => set({ pending: true, url })
export const navigationEnded = () => state.pending && set(IDLE)

export const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const snapshot = () => state
export const serverSnapshot = () => IDLE
