import { docs, route, z } from '@spunto/boiler/api'
import { Hono } from 'hono'

const Greeting = z.object({ message: z.string() }).meta({ id: 'Greeting' })

export const api = new Hono().get(
  '/hello/:name',
  route(
    { param: z.object({ name: z.string().min(1) }), responses: { 200: Greeting } },
    (c) => c.json({ message: `Hello, ${c.req.valid('param').name}` }, 200),
  ),
)

docs(api, { title: 'boiler-app' }) // /api/openapi.json and /api/docs
