import {
  createFromReadableStream,
  createFromFetch,
  setServerCallback,
  createTemporaryReferenceSet,
  encodeReply,
} from '@vitejs/plugin-rsc/browser'
import React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { rscStream } from 'rsc-html-stream/client'
import type { RscPayload } from './render.js'
import { GlobalErrorBoundary } from './error-boundary.js'
import { locationChanged, navigationEnded, navigationStarted, PageNumber, pageOf, reloads, setPageOnScreen, setRefresher, snapshot } from './navigation-store.js'
import { createRscRenderRequest, staticPayload } from './request.js'
import { navigate } from '../navigation.js'

// Boiler: a page of a static export (`boiler({ export })`) fetches the next pages' payloads as files
const isStatic = '__BOILER_STATIC' in globalThis

// Boiler: back and forward return to where each page was scrolled. Left to itself, the browser restores the position
// at once, on the page still on screen — the one it belongs to isn't fetched yet, and may be too short to scroll that
// far. Boiler keeps each history entry's position (by the Navigation API's entry key, kept across reloads) and
// restores it once that entry's page is rendered. Without the Navigation API, the browser does as before.
const history_ = (globalThis as { navigation?: { currentEntry: { key: string } | null } }).navigation
const entryKey = () => history_?.currentEntry?.key
const SCROLL_STORAGE = 'boiler:scroll'
const positions = new Map<string, [number, number]>()
try {
  if (history_) for (const [key, at] of JSON.parse(sessionStorage.getItem(SCROLL_STORAGE) ?? '[]')) positions.set(key, at)
} catch {} // no sessionStorage (a privacy setting): positions last as long as the page
function restoreScroll() {
  const at = positions.get(entryKey()!)
  if (at) window.scrollTo(...at)
  return Boolean(at)
}

async function main() {
  // stash `setPayload` function to trigger re-rendering
  // from outside of `BrowserRoot` component (e.g. server function call, navigation, hmr)
  let setPayload: (v: RscPayload) => void
  let scrollPending = false
  let restorePending = false // back/forward: the position the entry was left at
  // Only the latest fetch of a page may put it on screen. A newer one aborts
  // an older one still waiting for its answer; once handed to React, a page is
  // never aborted (its stream would end in an error): React drops it for the
  // newer state by itself.
  let waiting: AbortController | undefined
  let latest = 0
  let shown = 0 // the fetch whose page was last handed to React

  // deserialize RSC stream back to React VDOM for CSR
  const initialPayload = await createFromReadableStream<RscPayload>(
    // initial RSC stream is injected in SSR stream as <script>...FLIGHT_DATA...</script>
    rscStream,
  )

  // browser root component to (re-)render RSC payload as state
  function BrowserRoot() {
    const [{ payload, page }, setPayload_] = React.useState({ payload: initialPayload, page: 0 })

    React.useEffect(() => {
      setPayload = (v) => {
        const next = { payload: v, page: shown }
        React.startTransition(() => setPayload_(next))
      }
    }, [setPayload_])

    // after a navigation, once the new page is on screen: it is over, and the
    // page shows its top, or its #hash
    React.useLayoutEffect(() => {
      if (shown === latest) navigationEnded() // not while a newer one is under way
      if (restorePending) {
        restorePending = false
        restoreScroll()
      }
      if (!scrollPending) return
      scrollPending = false
      const id = decodeURIComponent(window.location.hash.slice(1))
      const target = id && document.getElementById(id)
      if (target) target.scrollIntoView()
      else window.scrollTo(0, 0)
    }, [payload])

    // Boiler: the page is hydrated (its first effects run after hydration):
    // `<html data-hydrated>`, for CSS that tells inert buttons from live ones
    React.useEffect(() => {
      document.documentElement.setAttribute('data-hydrated', '')
      // back to an entry of an earlier document (left before a reload): the browser, told not to restore it, doesn't
      if ((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward')
        restoreScroll()
    }, [])

    // re-fetch/render on client side navigation
    React.useEffect(() => {
      return listenNavigation((scroll, restore, samePath) => fetchRscPayload({ scroll, restore, samePath, navigation: true }))
    }, [])

    return <PageNumber.Provider value={page}>{payload.root}</PageNumber.Provider>
  }

  // re-fetch RSC and trigger re-rendering
  // `navigation`: a link, history.pushState/replaceState or back/forward — it
  // shows in useNavigation() and data-navigating until the page is on screen
  // (not HMR). `scroll`: after a link or pushState, show the top of the new
  // page (or its #hash); on back/forward and on HMR, leave the scroll as is.
  // `refresh`: a network or server failure rejects, rather than reloading the
  // page (a page that refreshes itself every few seconds shouldn't on a blip)
  async function fetchRscPayload(options: { scroll?: boolean; restore?: boolean; samePath?: boolean; navigation?: boolean; refresh?: boolean } = {}) {
    const id = ++latest
    waiting?.abort()
    const controller = (waiting = new AbortController())
    if (options.navigation) {
      navigationStarted({ url: window.location.href, page: id, samePath: options.samePath, restore: options.restore })
    }
    try {
      const request = isStatic ? staticPayload(window.location.pathname) : createRscRenderRequest(window.location.href)
      const response = await fetch(request, { signal: controller.signal })
      // not a page of the app (a file, JSON, an HTML page served by a route of
      // its own): let the browser load it. On a static host, a page without a
      // payload (a 404): the browser gets the host's answer, 404.html.
      if (isStatic ? !response.ok : !response.headers.get('content-type')?.startsWith('text/x-component')) {
        window.location.reload()
        return
      }
      const payload = await createFromFetch<RscPayload>(Promise.resolve(response))
      if (id !== latest) return // a newer navigation started meanwhile
      if (waiting === controller) waiting = undefined
      scrollPending = Boolean(options.scroll)
      restorePending = Boolean(options.restore)
      shown = id
      setPayload(payload)
    } catch (error) {
      if (controller.signal.aborted) return
      if (options.refresh) throw error
      // the network or the server failed: the browser shows it best
      console.error(error)
      window.location.reload()
    }
  }

  // Boiler: `refresh()` fetches the page again like a navigation that stays
  // in place (newer navigations win), and leaves one under way alone
  setRefresher(() => (snapshot().pending ? Promise.resolve() : fetchRscPayload({ refresh: true })))

  // register a handler which will be internally called by React
  // on server function request after hydration.
  setServerCallback(async (id, args) => {
    const temporaryReferences = createTemporaryReferenceSet()
    const renderRequest = createRscRenderRequest(window.location.href, {
      id,
      body: await encodeReply(args, { temporaryReferences }),
    })
    const payload = await createFromFetch<RscPayload>(fetch(renderRequest), {
      temporaryReferences,
    })
    // Boiler: an action that called `redirect()` sends no page: go there
    if (payload.redirect !== undefined) navigate(payload.redirect)
    else setPayload(payload)
    const { ok, data } = payload.returnValue!
    if (!ok) throw data
    return data
  })

  // hydration
  const browserRoot = (
    <React.StrictMode>
      <GlobalErrorBoundary>
        <BrowserRoot />
      </GlobalErrorBoundary>
    </React.StrictMode>
  )
  if ('__NO_HYDRATE' in globalThis) {
    createRoot(document).render(browserRoot)
  } else {
    hydrateRoot(document, browserRoot, {
      formState: initialPayload.formState,
    })
  }

  // implement server HMR by triggering re-fetch/render of RSC upon server code change
  if (import.meta.hot) {
    import.meta.hot.on('rsc:update', () => {
      fetchRscPayload()
    })
  }
}

// Client-side navigation: same-origin links, history.pushState/replaceState
// and back/forward fetch the new page's RSC payload. Only a change of path or
// query is a navigation: a #hash alone is left to the browser (it scrolls).
function listenNavigation(onNavigation: (scroll: boolean, restore: boolean, samePath: boolean) => void) {
  const key = () => window.location.pathname + window.location.search
  // Boiler: the address the page on screen was fetched for. A shallow entry
  // (`navigate(href, { shallow: true })`) says it in its state: back/forward
  // to it fetches nothing if that page is on screen.
  let current = pageOf(window.history.state) ?? key()
  setPageOnScreen(current)
  // The page React draws: until a navigation is over, still the one it left
  let drawn = current
  const path = (page: string) => page.split('?')[0]
  // Boiler: the entry the page on screen belongs to, until the address changes
  let entry = entryKey()
  const keepScroll = (key = entryKey()) => {
    // not while the next page is on its way: what is on screen isn't the entry's page
    if (key && !snapshot().pending) positions.set(key, [window.scrollX, window.scrollY])
  }
  const navigate = (scroll: boolean, restore = false) => {
    // the entry just left: where it was scrolled, before a scroll event says it (they come a frame later)
    keepScroll(entry)
    entry = entryKey()
    const page = pageOf(window.history.state) ?? key()
    locationChanged()
    if (page === current) {
      if (restore) restoreScroll() // the same page (another #hash, a shallow entry): at once
      return
    }
    if (!snapshot().pending) drawn = current
    const samePath = path(page) === path(drawn)
    current = page
    setPageOnScreen(page)
    onNavigation(scroll, restore, samePath)
  }

  const onPopState = () => navigate(false, true)
  window.addEventListener('popstate', onPopState)

  const onScroll = () => keepScroll()
  // Leaving the document (a reload, another site): the browser restores its scroll when it comes back, as usual, and
  // the positions kept wait in sessionStorage for back/forward to the entries of this document.
  const onPageHide = () => {
    window.history.scrollRestoration = 'auto'
    try {
      sessionStorage.setItem(SCROLL_STORAGE, JSON.stringify([...positions].slice(-100)))
    } catch {}
  }
  const onPageShow = () => {
    window.history.scrollRestoration = 'manual'
  }
  if (history_) {
    window.history.scrollRestoration = 'manual'
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow) // back from the bfcache
  }

  const oldPushState = window.history.pushState
  window.history.pushState = function (...args) {
    const res = oldPushState.apply(this, args)
    navigate(true)
    return res
  }

  const oldReplaceState = window.history.replaceState
  window.history.replaceState = function (...args) {
    const res = oldReplaceState.apply(this, args)
    navigate(false)
    return res
  }

  function onClick(e: MouseEvent) {
    const link = (e.target as Element).closest('a')
    if (
      link &&
      link instanceof HTMLAnchorElement &&
      link.href &&
      (!link.target || link.target === '_self') &&
      link.origin === location.origin &&
      !link.hasAttribute('download') &&
      !link.hasAttribute('data-reload') && // opt out: a full page load
      !reloads(link.pathname) && // another server's page (`boiler({ reload })`): the same
      link.pathname + link.search !== key() && // same page, maybe another #hash: the browser's job
      e.button === 0 && // left clicks only
      !e.metaKey && // open in new tab (mac)
      !e.ctrlKey && // open in new tab (windows)
      !e.altKey && // download
      !e.shiftKey &&
      !e.defaultPrevented
    ) {
      e.preventDefault()
      history.pushState(null, '', link.href)
    }
  }
  document.addEventListener('click', onClick)

  return () => {
    document.removeEventListener('click', onClick)
    window.removeEventListener('popstate', onPopState)
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('pagehide', onPageHide)
    window.removeEventListener('pageshow', onPageShow)
    window.history.pushState = oldPushState
    window.history.replaceState = oldReplaceState
  }
}

main()
