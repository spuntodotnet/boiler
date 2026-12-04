'use client'

import { useState } from 'react'

/** Used by /heavy only: no other page should load it. */
export function Heavy() {
  const [open, setOpen] = useState(false)
  return (
    <button id="heavy" onClick={() => setOpen(!open)}>
      {open ? 'heavy-client-component-marker open' : 'heavy-client-component-marker'}
    </button>
  )
}
