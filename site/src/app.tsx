import { SPUNTO_LOGO_TONES, spuntoLogoSvg } from '@spunto/design-system/brand'
import { createApp } from '@spunto/boiler'
import type { Context } from 'hono'
import { promise, SITE_URL } from './brand'
import { HOME_COPY } from './home/copy'
import { pageBySlug, pages } from './docs'
import { Layout } from './Layout'
import { DocPage } from './pages/DocPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ogCardFor, ogCards } from './og'
import { sitemap } from './seo'
import { SearchPage } from './pages/SearchPage'
import { api } from './server/api'

// boiler.spunto.net: the home in English and French (pages/HomePage.tsx, the design system's blocks), the docs (MDX), this
// site's own API, and what crawlers and LLMs read.
const app = createApp({ layout: Layout })

app.get('/healthz', (c) => c.text('ok'))
app.route('/api', api)

// the home, in English and in French (home/copy.ts)
app.get('/', (c) => c.render(<HomePage />, { title: HOME_COPY.en.title, description: HOME_COPY.en.description }))
app.get('/fr', (c) => c.render(<HomePage locale="fr" />, { title: HOME_COPY.fr.title, description: HOME_COPY.fr.description }))

app.get('/docs', (c) => renderDoc(c, 'index'))
app.get('/docs/:slug{.+}', (c) => renderDoc(c, c.req.param('slug')))
function renderDoc(c: Context, slug: string) {
  const page = pageBySlug.get(slug)
  if (!page) return c.notFound()
  return c.render(<DocPage page={page} />, { title: `${page.title} — Spunto Boiler`, description: page.description })
}

app.get('/search', (c) => {
  const query = c.req.query('q') ?? ''
  return c.render(<SearchPage query={query} />, { title: 'Search — Spunto Boiler', description: 'Search the docs of Spunto Boiler.' })
})

// an hour: Cloudflare keeps it at the edge too, and the brand's tone may change
const favicon = spuntoLogoSvg(SPUNTO_LOGO_TONES.boiler, { title: 'Spunto Boiler' })
app.get('/favicon.svg', (c) => c.body(favicon, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' }))

// https://llmstxt.org: the docs as an index, and in full
app.get('/llms.txt', (c) =>
  c.text(
    [
      '# Spunto Boiler',
      '',
      `> ${promise}`,
      '',
      'npm: @spunto/boiler · source: https://github.com/spuntodotnet/boiler · full docs: /llms-full.txt',
      '',
      '## Docs',
      '',
      ...pages.map((p) => `- [${p.title}](${SITE_URL}${p.href}): ${p.description}`),
      '',
    ].join('\n'),
  ),
)
app.get('/llms-full.txt', (c) => c.text(pages.map((p) => `# ${p.title}\n\n${p.description}\n\n${p.text}\n`).join('\n\n')))

app.get('/robots.txt', (c) => c.text(`User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`))
app.get('/sitemap.xml', (c) => c.body(sitemap(), 200, { 'content-type': 'application/xml' }))

// The Open Graph cards, for scripts/og.ts to capture into public/og/: in dev only, the build has their PNGs.
if (import.meta.env.DEV) {
  app.get('/__og', (c) => c.json(ogCards()))
  app.get('/__og/:slug{.+}', (c) => {
    const card = ogCardFor(c.req.param('slug'))
    return card ? c.render(card, { title: 'Open Graph card' }) : c.notFound()
  })
}

app.notFound((c) => c.render(<NotFoundPage />, { title: 'Not found — Spunto Boiler', status: 404 }))

export default app
