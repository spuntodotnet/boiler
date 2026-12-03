// The same numbers as JSON: the live tile polls it with the typed client, and
// anything else (a script, a spreadsheet) can too. /api/docs documents it.
import { docs, route, z } from '@spunto/boiler/api'
import { Hono } from 'hono'
import { Point, Range, Row, Totals, warehouse } from './warehouse'

const query = z.object({ range: Range.default('30d') })

export const api = new Hono()
  .get(
    '/live',
    route(
      {
        summary: 'Visitors right now',
        tags: ['Metrics'],
        responses: { 200: z.object({ visitors: z.number().int(), at: z.string() }).meta({ id: 'Live' }) },
      },
      async (c) => c.json(await warehouse.live(), 200),
    ),
  )
  .get(
    '/totals',
    route({ summary: 'Totals over a range', tags: ['Metrics'], query, responses: { 200: Totals } }, async (c) =>
      c.json(await warehouse.totals(c.req.valid('query').range), 200),
    ),
  )
  .get(
    '/traffic',
    route({ summary: 'Visits per day', tags: ['Metrics'], query, responses: { 200: Point.array() } }, async (c) =>
      c.json(await warehouse.traffic(c.req.valid('query').range), 200),
    ),
  )
  .get(
    '/pages',
    route({ summary: 'The most visited pages', tags: ['Metrics'], query, responses: { 200: Row.array() } }, async (c) =>
      c.json(await warehouse.topPages(c.req.valid('query').range), 200),
    ),
  )

docs(api, { title: 'Pulse', description: 'The metrics of the dashboard example.' })

export type Api = typeof api
