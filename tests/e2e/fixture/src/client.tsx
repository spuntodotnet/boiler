'use client'

import { navigate, refresh, useHydrated, useLocation, useNavigation, useSearchParams } from '@spunto/boiler/navigation'
import { useState } from 'react'

export function Indicator() {
  const { pending, url } = useNavigation()
  return (
    <p id="indicator" data-pending={pending ? 'yes' : 'no'}>
      {pending ? `going to ${new URL(url!).pathname}` : 'idle'}
    </p>
  )
}

/** Lives in the layout: keeps its state across navigations. */
export function Counter() {
  const [n, setN] = useState(0)
  return (
    <button id="counter" onClick={() => setN(n + 1)}>
      {n}
    </button>
  )
}

export function GoButton(props: { href: string; replace?: boolean }) {
  return (
    <button id={`go-${props.href.replace(/\W/g, '')}`} onClick={() => navigate(props.href, { replace: props.replace })}>
      go {props.href}
    </button>
  )
}

/** Throws while rendering, on the server (SSR) as in the browser. */
export function ClientBoom(): never {
  throw new Error('boom: in a client component')
}

/** Renders the page again on the server; counts the refreshes it saw end. */
export function RefreshButton() {
  const [done, setDone] = useState(0)
  return (
    <button id="refresh" onClick={() => refresh().then(() => setDone((n) => n + 1))}>
      refreshed {done}
    </button>
  )
}

/** Disabled until hydrated: its click does something only then. */
export function HydratedButton() {
  const hydrated = useHydrated()
  const [clicked, setClicked] = useState(false)
  return (
    <button id="hydrated" disabled={!hydrated} onClick={() => setClicked(true)}>
      {clicked ? 'clicked' : hydrated ? 'ready' : 'loading'}
    </button>
  )
}

/** Calls an action that redirects, from JavaScript: notes what the call resolved to (`window.leaveCall`). */
export function LeaveButton(props: { leave: () => Promise<void> }) {
  return (
    <button
      id="leave-js"
      onClick={() => {
        const w = window as { leaveCall?: { settled: boolean; value?: unknown } }
        w.leaveCall = { settled: false }
        props.leave().then((value) => (w.leaveCall = { settled: true, value }))
      }}
    >
      Write and leave (JS)
    </button>
  )
}

/** A panel whose state is in the address, read only here: opened and closed without fetching the page again. */
export function Panel() {
  const params = useSearchParams()
  const { pathname } = useLocation()
  const open = params.get('panel')
  return (
    <div>
      <p id="panel">{open ? `panel ${open}` : 'no panel'}</p>
      <p id="where">{pathname}</p>
      <button id="open" onClick={() => navigate(`?${new URLSearchParams({ ...Object.fromEntries(params), panel: 'open' })}`, { shallow: true })}>Open</button>
      <button id="close" onClick={() => history.back()}>Close</button>
    </div>
  )
}
