// The JSON API, for whoever isn't a browser (an app, a partner, a script).
// `docs()` serves /api/openapi.json and /api/docs.
import { docs, route, z } from '@spunto/boiler/api'
import { Hono } from 'hono'
import { CatalogQuery, catalog, Product } from './catalog'

const NotFound = z.object({ error: z.string() }).meta({ id: 'NotFound' })

export const api = new Hono()
  .get(
    '/products',
    route(
      { summary: 'Search the catalogue', tags: ['Catalogue'], query: CatalogQuery, responses: { 200: Product.array() } },
      async (c) => c.json(await catalog.list(c.req.valid('query')), 200),
    ),
  )
  .get(
    '/products/:id',
    route(
      {
        summary: 'Read a product',
        tags: ['Catalogue'],
        param: z.object({ id: z.string() }),
        responses: { 200: Product, 404: { schema: NotFound, description: 'No such product' } },
      },
      async (c) => {
        const product = await catalog.get(c.req.valid('param').id)
        return product ? c.json(product, 200) : c.json({ error: 'No such product' }, 404)
      },
    ),
  )

docs(api, { title: 'Comptoir', description: 'The catalogue of the store example.' })

export type Api = typeof api
