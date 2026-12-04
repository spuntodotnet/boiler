import { createApp } from '@spunto/boiler'
import { pageBySlug, pages, searchIndex } from './docs'
import { Layout } from './Layout'

const app = createApp({ layout: Layout })

app.get('/', (c) =>
  c.render(
    <>
      <h1>Docs</h1>
      <p className="lead">A documentation site in MDX, exported to static files by Boiler.</p>
      <ul className="cards">
        {pages.map((p) => (
          <li key={p.slug}>
            <a href={p.href}>{p.title}</a>
            <p>{p.description}</p>
          </li>
        ))}
      </ul>
    </>,
    { title: 'Docs', description: 'A documentation site exported to static files.' },
  ),
)

app.get('/docs/:slug', (c) => {
  const page = pageBySlug.get(c.req.param('slug'))
  if (!page) return c.notFound()
  const i = pages.indexOf(page)
  const [previous, next] = [pages[i - 1], pages[i + 1]]
  return c.render(
    <article>
      <h1>{page.title}</h1>
      <p className="lead">{page.description}</p>
      <page.Content />
      <nav className="pager">
        {previous && <a href={previous.href} rel="prev">← {previous.title}</a>}
        {next && <a href={next.href} rel="next">{next.title} →</a>}
      </nav>
    </article>,
    { title: `${page.title} — Docs`, description: page.description },
  )
})

// Not pages, exported as files all the same.
app.get('/search.json', (c) => c.json(searchIndex()))
// The site's address, for absolute URLs: the request's — the export's `origin` (vite.config.ts), or the server's.
const site = (url: string) => new URL(url).origin
app.get('/robots.txt', (c) => c.text(`User-agent: *\nAllow: /\nSitemap: ${site(c.req.url)}/sitemap.xml\n`))
app.get('/sitemap.xml', (c) => {
  const urls = ['/', ...pages.map((p) => p.href)].map((p) => `<url><loc>${site(c.req.url)}${p}</loc></url>`).join('')
  return c.body(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, 200, {
    'content-type': 'application/xml',
  })
})

// 404.html in the export: static hosts serve it for a path they don't have.
app.notFound((c) =>
  c.render(
    <>
      <h1>Page not found</h1>
      <p><a href="/">Back to the docs</a></p>
    </>,
    { title: 'Page not found', status: 404 },
  ),
)

export default app
