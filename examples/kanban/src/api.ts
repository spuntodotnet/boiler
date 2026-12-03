// The board as JSON, for a script, a CLI, another service. /api/docs.
import { docs, route, z } from '@spunto/boiler/api'
import { Hono } from 'hono'
import { board, Card, NewCard, Status } from './board'

const NotFound = z.object({ error: z.string() }).meta({ id: 'NotFound' })
const id = z.object({ id: z.string() })

export const api = new Hono()
  .get(
    '/cards',
    route({ summary: 'Every card', tags: ['Cards'], responses: { 200: Card.array() } }, async (c) =>
      c.json(await board.list(), 200),
    ),
  )
  .post(
    '/cards',
    route({ summary: 'Add a card', tags: ['Cards'], json: NewCard, responses: { 201: Card } }, async (c) =>
      c.json(await board.add(c.req.valid('json')), 201),
    ),
  )
  .patch(
    '/cards/:id',
    route(
      {
        summary: 'Move a card',
        tags: ['Cards'],
        param: id,
        json: z.object({ status: Status }),
        responses: { 200: Card, 404: NotFound },
      },
      async (c) => {
        const card = await board.move(c.req.valid('param').id, c.req.valid('json').status)
        return card ? c.json(card, 200) : c.json({ error: 'No such card' }, 404)
      },
    ),
  )

docs(api, { title: 'Kanban', description: 'The board of the kanban example.' })

export type Api = typeof api
