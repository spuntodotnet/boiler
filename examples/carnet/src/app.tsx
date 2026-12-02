import { createApp } from '@spunto/boiler'
import { ArticlePage } from './pages/ArticlePage'
import { HomePage } from './pages/HomePage'
import { Layout } from './pages/Layout'
import { NotFoundPage } from './pages/NotFoundPage'
import { api } from './server/api'
import { articles } from './server/services'

// The whole app: the API under /api, and the pages, rendered as Server Components.
const app = createApp({ layout: Layout })

app.get('/healthz', (c) => c.text('ok'))
app.route('/api', api)

app.get('/', (c) =>
  c.render(<HomePage />, {
    title: 'Carnet — Hono and Server Components',
    description:
      'A Hono app serving a Zod-validated API documented in OpenAPI, and pages as React Server Components.',
  }),
)

app.get('/articles/:slug', async (c) => {
  const article = await articles.get(c.req.param('slug'))
  if (!article) return c.notFound()
  return c.render(<ArticlePage article={article} />, {
    title: `${article.title} — Carnet`,
    description: article.excerpt,
  })
})

app.notFound((c) => c.render(<NotFoundPage />, { title: 'Page not found', status: 404 }))

export default app
