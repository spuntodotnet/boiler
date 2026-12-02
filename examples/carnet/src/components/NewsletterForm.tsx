'use client'

import { useActionState } from 'react'
import { subscribe } from '../actions'

// The form works without JavaScript too: the server action is posted to the
// page and its result comes back in the HTML.
export function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribe, null)
  return (
    <form action={action} className="card newsletter">
      <input type="text" name="email" placeholder="you@example.com" />
      <button disabled={pending}>Subscribe</button>
      {state && <p className={state.ok ? 'ok' : 'error'}>{state.message}</p>}
    </form>
  )
}
