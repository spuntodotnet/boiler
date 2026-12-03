'use client'

import { useState } from 'react'

// A client component: the only code the browser receives.
export function Counter() {
  const [n, setN] = useState(0)
  return <button onClick={() => setN(n + 1)}>Clicked {n} times</button>
}
