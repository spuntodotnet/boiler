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
import { createRscRenderRequest } from './request.js'

async function main() {
  // stash `setPayload` function to trigger re-rendering
  // from outside of `BrowserRoot` component (e.g. server function call, navigation, hmr)
  let setPayload: (v: RscPayload) => void
  let scrollPending = false

  // deserialize RSC stream back to React VDOM for CSR
  const initialPayload = await createFromReadableStream<RscPayload>(
    // initial RSC stream is injected in SSR stream as <script>...FLIGHT_DATA...</script>
    rscStream,
  )

  // browser root component to (re-)render RSC payload as state
  function BrowserRoot() {
    const [payload, setPayload_] = React.useState(initialPayload)

    React.useEffect(() => {
      setPayload = (v) => React.startTransition(() => setPayload_(v))
    }, [setPayload_])

    // after a navigation, once the new page is on screen: its top, or its #hash
    React.useLayoutEffect(() => {
      if (!scrollPending) return
      scrollPending = false
      const id = decodeURIComponent(window.location.hash.slice(1))
      const target = id && document.getElementById(id)
      if (target) target.scrollIntoView()
      else window.scrollTo(0, 0)
    }, [payload])

    // re-fetch/render on client side navigation
    React.useEffect(() => {
      return listenNavigation((scroll) => fetchRscPayload(scroll))
    }, [])

    return payload.root
  }

  // re-fetch RSC and trigger re-rendering
  // `scroll`: after a link or pushState, show the top of the new page (or its
  // #hash); on back/forward and on HMR, leave the scroll where it is.
  async function fetchRscPayload(scroll = false) {
    const renderRequest = createRscRenderRequest(window.location.href)
    const response = await fetch(renderRequest)
    // not a page of the app (a file, JSON, an HTML page served by a route of
    // its own): let the browser load it
    if (!response.headers.get('content-type')?.startsWith('text/x-component')) {
      window.location.reload()
      return
    }
    const payload = await createFromFetch<RscPayload>(Promise.resolve(response))
    scrollPending = scroll
    setPayload(payload)
  }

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
    setPayload(payload)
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
function listenNavigation(onNavigation: (scroll: boolean) => void) {
  const key = () => window.location.pathname + window.location.search
  let current = key()
  const navigate = (scroll: boolean) => {
    if (key() === current) return
    current = key()
    onNavigation(scroll)
  }

  const onPopState = () => navigate(false)
  window.addEventListener('popstate', onPopState)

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
    window.history.pushState = oldPushState
    window.history.replaceState = oldReplaceState
  }
}

main()
