# @spunto/boiler

**A Hono app whose pages are React Server Components, built by Vite.** A Zod-validated API with its OpenAPI 3.1
document, server actions, and no JavaScript for what isn't interactive.

```sh
npm create @spunto/boiler@latest my-app
```

Or in an existing project:

```sh
npm i @spunto/boiler hono zod react react-dom
npm i -D vite
```

```ts
// vite.config.ts
import boiler from '@spunto/boiler/vite'
import { defineConfig } from 'vite'

export default defineConfig({ plugins: [boiler()] })
```

```tsx
// src/app.tsx — a plain Hono app; pages are routes that render server components
import { createApp } from '@spunto/boiler'
import { api } from './api'

const app = createApp()
app.route('/api', api)
app.get('/articles/:slug', async (c) => {
  const article = await db.articles.get(c.req.param('slug')) // straight from the server, no fetch
  if (!article) return c.notFound()
  return c.render(<ArticlePage article={article} />, { title: article.title })
})
export default app
```

```ts
// src/api.ts — validated by Zod, responses checked at compile time, OpenAPI generated
import { docs, route, z } from '@spunto/boiler/api'
import { Hono } from 'hono'

export const api = new Hono().post(
  '/articles/:slug/like',
  route(
    { param: z.object({ slug: z.string() }), responses: { 200: Likes, 404: ApiError } },
    async (c) => c.json({ likes: await articles.like(c.req.valid('param').slug) }, 200),
  ),
)
docs(api, { title: 'My API' }) // /api/openapi.json, /api/docs
```

Invalid inputs, malformed JSON included, answer `400 { error, issues }`. Permissions go in a Hono middleware before
`route()`, so they are checked before the body is read:
`api.post('/articles', requireEditor, route({ json: NewArticle }), (c) => …)`.

`vite` to develop, `vite build` then `boiler start` in production — or `boiler({ export: true })`, and `vite build`
also writes the site as static files (HTML and RSC payloads) for any static host.

**Docs: https://boiler.spunto.net** · Source: https://github.com/spuntodotnet/boiler · MIT
