'use client'

import { hc } from 'hono/client'
import { useEffect, useState } from 'react'
import type { Api } from '../api' // types only: nothing of the server is bundled

// The one client component: it polls /api/live every two seconds with Hono's
// typed client. Rendered on the server first, with no number yet.
export function LiveTile() {
  const [visitors, setVisitors] = useState<number | null>(null)
  useEffect(() => {
    const client = hc<Api>(`${location.origin}/api`)
    let stop = false
    async function poll() {
      const res = await client.live.$get().catch(() => null)
      if (res?.ok && !stop) setVisitors((await res.json()).visitors)
    }
    poll()
    const timer = setInterval(poll, 2000)
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [])
  return (
    <div className="tile live">
      <p><span className="dot" aria-hidden /> On the site now</p>
      <strong>{visitors ?? '–'}</strong>
      <small>every 2 s, from /api/live</small>
    </div>
  )
}
