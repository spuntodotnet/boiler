// The JSON API: a plain `Hono`. `route(spec, handler)` validates the inputs with
// Zod, describes the route, and refuses at compile time an undeclared response;
// `docs()` serves /api/openapi.json and /api/docs from it.
import { docs, route } from '@spunto/boiler/api'
import { Hono } from 'hono'
import {
  ApiError,
  Article,
  ArticleSummary,
  Likes,
  SlugParam,
  SubscribeInput,
  Subscribers,
} from './schemas'
import { articles, newsletter } from './services'

const notFound = { schema: ApiError, description: 'No such article' }

// Chained routes: that is what lets the `hc` client infer the types.
export const api = new Hono()
  .get(
    '/articles',
    route(
      {
        summary: 'List the articles',
        tags: ['Articles'],
        responses: { 200: { schema: ArticleSummary.array(), description: 'Newest first' } },
      },
      async (c) => {
        const list = await articles.list()
        return c.json(list.map(({ body: _, ...a }) => a), 200)
      },
    ),
  )
  .get(
    '/articles/:slug',
    route(
      {
        summary: 'Read an article',
        tags: ['Articles'],
        param: SlugParam,
        responses: { 200: Article, 404: notFound },
      },
      async (c) => {
        const article = await articles.get(c.req.valid('param').slug)
        return article ? c.json(article, 200) : c.json({ error: 'No such article' }, 404)
      },
    ),
  )
  .post(
    '/articles/:slug/like',
    route(
      {
        summary: 'Like an article',
        tags: ['Articles'],
        param: SlugParam,
        responses: { 200: Likes, 404: notFound },
      },
      async (c) => {
        const likes = await articles.like(c.req.valid('param').slug)
        return likes === null ? c.json({ error: 'No such article' }, 404) : c.json({ likes }, 200)
      },
    ),
  )
  .post(
    '/newsletter',
    route(
      {
        summary: 'Subscribe to the newsletter',
        tags: ['Newsletter'],
        json: SubscribeInput,
        responses: { 201: Subscribers },
      },
      async (c) => {
        const count = await newsletter.subscribe(c.req.valid('json').email)
        return c.json({ count }, 201)
      },
    ),
  )

docs(api, { title: 'Carnet', description: 'The API of the Carnet example (Hono + Zod).' })

export type Api = typeof api
