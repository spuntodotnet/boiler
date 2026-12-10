import { SPUNTO_LOGO_TONES, spuntoLogoSvg } from '@spunto/design-system/brand'
import { createApp } from '@spunto/boiler'
import { docDescription, docsRoutes } from '@spunto/boiler/docs'
import { promise, SITE_URL } from './brand'
import { HOME_COPY } from './home/copy'
import { DOCS_BASE, docs, hrefOf, pagesOf, sectionOf } from './docs'
import { Layout } from './Layout'
import { markdownOf } from './llms'
import { components } from './pages/DocPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { docOgFile, ogCardFor, ogCards } from './og'
import { sitemap } from './seo'
import { SearchPage } from './pages/SearchPage'
import { api } from './server/api'
import { ogPng } from './server/og-image'

// boiler.spunto.net: the home in English and French (pages/HomePage.tsx, the design system's blocks), the docs (written
// in Spunto CMS, served by @spunto/boiler/docs: docs.ts), this site's own API, and what crawlers and LLMs read.
const app = createApp({ layout: Layout })

app.get('/healthz', (c) => c.text('ok'))
app.route('/api', api)

// the home, in English and in French (home/copy.ts)
app.get('/', (c) => c.render(<HomePage />, { title: HOME_COPY.en.title, description: HOME_COPY.en.description }))
app.get('/fr', (c) => c.render(<HomePage locale="fr" />, { title: HOME_COPY.fr.title, description: HOME_COPY.fr.description }))

// the docs: /docs (the introduction), /docs/<slug>, their images, their search (/docs/_search)
app.route(DOCS_BASE, docsRoutes(docs, { title: 'Spunto Boiler', separator: ' — ', components }))

// each page's Open Graph image, drawn from its title when first asked (server/og-image.tsx)
app.get('/og/docs/:file{.+\\.png}', async (c) => {
  const snapshot = await docs.current()
  const page = snapshot && pagesOf(snapshot).find((p) => docOgFile(p) === c.req.path)
  if (!page) return c.notFound()
  const png = await ogPng({ kicker: `Docs · ${sectionOf(snapshot, page) ?? 'Spunto Boiler'}`, title: page.title, text: docDescription(page), path: hrefOf(page) })
  // its address doesn't change with its title: an hour, and Cloudflare's copy with it
  return c.body(png as Uint8Array<ArrayBuffer>, 200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' })
})

app.get('/search', async (c) => {
  const query = c.req.query('q') ?? ''
  return c.render(<SearchPage docs={await docs.current()} query={query} />, { title: 'Search — Spunto Boiler', description: 'Search the docs of Spunto Boiler.' })
})

// an hour: Cloudflare keeps it at the edge too, and the brand's tone may change
const favicon = spuntoLogoSvg(SPUNTO_LOGO_TONES.boiler, { title: 'Spunto Boiler' })
app.get('/favicon.svg', (c) => c.body(favicon, 200, { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=3600' }))

// https://llmstxt.org: the docs as an index, and in full
app.get('/llms.txt', async (c) => {
  const snapshot = await docs.current()
  const pages = snapshot ? pagesOf(snapshot) : []
  return c.text(
    [
      '# Spunto Boiler',
      '',
      `> ${promise}`,
      '',
      'npm: @spunto/boiler · source: https://github.com/spuntodotnet/boiler · full docs: /llms-full.txt',
      '',
      '## Docs',
      '',
      ...pages.map((p) => `- [${p.title}](${SITE_URL}${hrefOf(p)}): ${docDescription(p)}`),
      '',
    ].join('\n'),
  )
})
app.get('/llms-full.txt', async (c) => {
  const snapshot = await docs.current()
  const pages = snapshot ? pagesOf(snapshot) : []
  return c.text(pages.map((p) => `# ${p.title}\n\n${docDescription(p)}\n\n${markdownOf(p, snapshot!)}\n`).join('\n\n'))
})

app.get('/robots.txt', (c) => c.text(`User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`))
app.get('/sitemap.xml', async (c) => c.body(await sitemap(), 200, { 'content-type': 'application/xml' }))

// The Open Graph cards, for scripts/og.ts to capture into public/og/: in dev only, the build has their PNGs.
if (import.meta.env.DEV) {
  app.get('/__og', (c) => c.json(ogCards()))
  app.get('/__og/:slug{.+}', (c) => {
    const card = ogCardFor(c.req.param('slug'))
    return card ? c.render(card, { title: 'Open Graph card' }) : c.notFound()
  })
}

app.notFound(async (c) => c.render(<NotFoundPage docs={await docs.current()} />, { title: 'Not found — Spunto Boiler', status: 404 }))

export default app
