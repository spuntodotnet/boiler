'use server'

import { board, NewCard, Status } from './board'

export type AddState = { error?: string; title?: string } | null

// Called by the form of a column, with or without JavaScript. The page is
// rendered again after it: the new card is there, nothing to refresh by hand.
export async function addCard(_prev: AddState, form: FormData): Promise<AddState> {
  const parsed = NewCard.safeParse({ title: form.get('title'), status: form.get('status') })
  if (!parsed.success) return { error: parsed.error.issues[0]!.message, title: String(form.get('title') ?? '') }
  await board.add(parsed.data)
  return null
}

// Bound to a card and a column on the server (`moveCard.bind(null, id, status)`):
// the arrows' forms carry them, the drag and drop calls it directly.
export async function moveCard(id: string, status: Status) {
  await board.move(id, Status.parse(status))
}

export async function deleteCard(id: string) {
  await board.remove(id)
}
