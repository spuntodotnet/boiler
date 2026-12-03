'use client'

import { useActionState, useEffect, useRef } from 'react'
import type { AddState } from '../actions'
import type { Status } from '../board'

// useActionState: the error comes back from the server, with or without
// JavaScript; the field empties once the card is added.
export function AddCardForm(props: { status: Status; action: (prev: AddState, form: FormData) => Promise<AddState> }) {
  const [state, action, pending] = useActionState(props.action, null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!pending && !state?.error && input.current) input.current.value = ''
  }, [pending, state])
  return (
    <form action={action} className="add">
      <input type="hidden" name="status" value={props.status} />
      <input ref={input} name="title" placeholder="Add a card" defaultValue={state?.title} aria-label={`New card in ${props.status}`} />
      <button disabled={pending}>Add</button>
      {state?.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  )
}
