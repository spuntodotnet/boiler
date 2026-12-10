// This site's own API, built with @spunto/boiler/api: the docs pages and their
// search. The search box of the docs calls it with Hono's typed client.
import { docs as apiDocs, route, z } from '@spunto/boiler/api'
import { Hono } from 'hono'
import { docDescription } from '@spunto/boiler/docs'
import { docs, hrefOf, pagesOf, search, sectionOf } from '../docs'

const PageSummary = z
  .object({
    title: z.string().meta({ example: 'Quickstart' }),
    description: z.string(),
    section: z.string().meta({ example: 'Getting started' }),
    href: z.string().meta({ example: '/docs/quickstart' }),
  })
  .meta({ id: 'PageSummary', description: 'A docs page' })

const SearchHit = z
  .object({
    title: z.string(),
    href: z.string(),
    section: z.string(),
    excerpt: z.string().meta({ description: 'Where the first word was found' }),
  })
  .meta({ id: 'SearchHit', description: 'A page that matches' })

export const api = new Hono()
  .get(
    '/pages',
    route(
      { summary: 'List the docs pages', tags: ['Docs'], responses: { 200: PageSummary.array() } },
      async (c) => {
        const snapshot = await docs.current()
        const pages = snapshot ? pagesOf(snapshot) : []
        return c.json(pages.map((p) => ({ title: p.title, description: docDescription(p), section: sectionOf(snapshot!, p) ?? '', href: hrefOf(p) })), 200)
      },
    ),
  )
  .get(
    '/search',
    route(
      {
        summary: 'Search the docs',
        description: 'Every word must appear in the page; titles and headings count more. Without `q`, no hit: the static export of the site writes this answer as a file.',
        tags: ['Docs'],
        query: z.object({
          q: z.string().trim().min(2, { error: 'Two characters at least' }).max(100).optional().meta({ example: 'openapi' }),
        }),
        responses: { 200: SearchHit.array() },
      },
      async (c) => {
        const snapshot = await docs.current()
        return c.json(snapshot ? search(snapshot, c.req.valid('query').q ?? '') : [], 200)
      },
    ),
  )

apiDocs(api, {
  title: 'Spunto Boiler — this site’s API',
  description: 'The API of boiler.spunto.net itself, written with `@spunto/boiler/api`: Zod-validated routes, this document generated from them.',
})

export type Api = typeof api
