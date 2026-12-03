// The board's data: the only code that touches it. Server actions (forms,
// drag and drop) and the JSON API both call it.
import { z } from '@spunto/boiler/api'

export const Status = z.enum(['todo', 'doing', 'done']).meta({ id: 'Status' })
export type Status = z.infer<typeof Status>
export const columns: { status: Status; title: string }[] = [
  { status: 'todo', title: 'To do' },
  { status: 'doing', title: 'Doing' },
  { status: 'done', title: 'Done' },
]

export const Card = z
  .object({ id: z.string(), title: z.string(), status: Status, createdAt: z.string() })
  .meta({ id: 'Card' })
export type Card = z.infer<typeof Card>

export const NewCard = z
  .object({
    title: z.string().trim().min(1, 'A card needs a title').max(120, 'At most 120 characters'),
    status: Status.default('todo'),
  })
  .meta({ id: 'NewCard' })

// In memory for the demo, shared by every visitor: a real app would have a
// database, and a board per team.
const cards = new Map<string, Card>()
let next = 1
const seed: [string, Status][] = [
  ['Write the README', 'done'],
  ['Pages are Hono routes', 'done'],
  ['Drag a card to another column', 'doing'],
  ['Turn JavaScript off and move a card with its arrows', 'todo'],
  ['Read the board as JSON: /api/cards', 'todo'],
]
for (const [title, status] of seed) add({ title, status })

function add(input: { title: string; status: Status }) {
  const card: Card = { id: String(next++), ...input, createdAt: new Date().toISOString() }
  cards.set(card.id, card)
  return card
}

export const board = {
  async list() {
    return [...cards.values()]
  },
  async add(input: z.input<typeof NewCard>) {
    if (cards.size >= 200) cards.delete(cards.keys().next().value!) // a public demo: keep it small
    return add(NewCard.parse(input))
  },
  async move(id: string, status: Status) {
    const card = cards.get(id)
    if (!card) return null
    // moved to the end of its new column
    cards.delete(id)
    cards.set(id, { ...card, status })
    return cards.get(id)!
  },
  async remove(id: string) {
    return cards.delete(id)
  },
}
