import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { anchorOf, createDocs, createLocalizedDocs, docAlternates, docHref, docSitemap, DocBody, type Docs, type DocsSource, docSections, docsRoutes, docView, searchDocs, type SourcePage, slugify, spuntoCms, staticSource } from '../src/docs'

const page = (id: string, title: string, children: SourcePage[] = []): SourcePage => ({
  id,
  title,
  blocks: [{ id: `${id}-p`, type: 'paragraph', indent: 0, text: [{ text: `About ${title}.` }] }],
  children,
})

// A source whose pages the test changes, and which can fail.
function source(key: string) {
  const state = { pages: [page('a', 'Getting started')], fail: false, reads: 0 }
  const src: DocsSource = {
    key,
    async pages() {
      state.reads++
      if (state.fail) throw new Error('CMS down')
      return state.pages
    },
    file: async () => null,
  }
  return { state, src }
}

const opened: Docs[] = []
const open = (...args: Parameters<typeof createDocs>) => {
  const docs = createDocs(...args)
  opened.push(docs)
  return docs
}
afterEach(() => {
  for (const d of opened.splice(0)) d.stop()
  vi.restoreAllMocks()
})

describe('createDocs', () => {
  it('reads the pages once, then visits read what it kept', async () => {
    const { state, src } = source('once')
    const docs = open({ source: src })
    const s = await docs.current()
    expect([...s!.pages.keys()]).toEqual(['getting-started'])
    await docs.current()
    expect(state.reads).toBe(1)
  })

  it('keeps the previous pages when a read fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { state, src } = source('fail')
    const docs = open({ source: src })
    await docs.current()
    state.fail = true
    state.pages = []
    await docs.refresh()
    expect([...(await docs.current())!.pages.keys()]).toEqual(['getting-started'])
  })

  it('waits for the first read no longer than `wait`', async () => {
    const docs = open({ source: { key: 'slow', pages: () => new Promise(() => {}), file: async () => null }, wait: 20 })
    expect(await docs.current()).toBeNull()
  })

  it('reads again every `every` ms', async () => {
    const { state, src } = source('loop')
    const docs = open({ source: src, every: 20 })
    await docs.current()
    state.pages = [page('a', 'Start here')]
    await vi.waitFor(async () => expect([...(await docs.current())!.pages.keys()]).toEqual(['start-here']))
    // the old slug of a renamed page leads to it
    expect(docs.renamed('getting-started')).toBe('start-here')
  })

  it('keeps one loop per source: a new createDocs() takes the pages of the previous one', async () => {
    const { state, src } = source('reloaded')
    await open({ source: src }).current()
    const again = open({ source: src })
    expect(await again.current()).not.toBeNull()
    expect(state.reads).toBe(1)
  })

  it('gives each page a unique slug, sub-pages included', async () => {
    const docs = open({ source: staticSource([page('a', 'Logs', [page('b', 'Logs'), page('c', 'Évènements & co')])]) })
    expect([...(await docs.current())!.pages.keys()]).toEqual(['logs', 'logs-2', 'evenements-co'])
    expect(slugify('  ')).toBe('page')
  })

  it('takes the slug, the description and the section the source gives', async () => {
    const tree: SourcePage[] = [
      { ...page('a', 'Introduction'), slug: '/', section: 'Start', description: 'What it is.' },
      { ...page('b', 'Examples', [{ ...page('c', 'Store'), slug: 'examples/Store' }]), section: 'Start' },
      { ...page('d', 'API routes'), slug: ' api ', section: 'Guides' },
      page('e', 'FAQ'),
    ]
    const s = (await open({ source: staticSource(tree) }).current())!
    expect([...s.pages.keys()]).toEqual(['', 'examples', 'examples/store', 'api', 'faq'])
    expect(s.pages.get('')).toMatchObject({ title: 'Introduction', description: 'What it is.', section: 'Start' })
    expect(docSections(s.tree).map((g) => [g.title, g.nodes.map((n) => n.slug)])).toEqual([
      ['Start', ['', 'examples']],
      ['Guides', ['api']],
      [null, ['faq']],
    ])
  })
})

describe('spuntoCms', () => {
  it('reads the published pages, their sub-pages and their properties', async () => {
    const item = (id: string, title: string, properties: Record<string, unknown>) => ({ id, title, icon: null, updatedAt: '2026-12-10T00:00:00Z', properties, blocks: { blocks: [] } })
    const responses: Record<string, unknown> = {
      '/collections/col/pages?limit=200': { rows: [{ id: 'a', hasChildren: true }, { id: 'draft', hasChildren: false }], nextCursor: null },
      '/collections/col/pages?limit=200&parentId=a': { rows: [{ id: 'b', hasChildren: false }], nextCursor: null },
      '/items/a?version=published': item('a', 'Examples', { slug: 'examples', summary: 'Five apps.', section: 'Start' }),
      '/items/b?version=published': item('b', 'Store', { slug: 'examples/store', summary: 3 }),
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const path = String(url).replace('https://cms.test/api/workspaces/ws', '')
      return path in responses ? Response.json(responses[path]) : new Response('Not found', { status: 404 })
    })
    const source = spuntoCms({ workspace: 'ws', collection: 'col', apiKey: 'k', url: 'https://cms.test/api/', properties: { description: 'summary' } })
    const [examples, ...rest] = await source.pages()
    expect(rest).toEqual([]) // the draft isn't published
    expect(examples).toMatchObject({ title: 'Examples', slug: 'examples', description: 'Five apps.', section: 'Start' })
    // a property that isn't text is ignored
    expect(examples!.children![0]).toMatchObject({ title: 'Store', slug: 'examples/store', description: null, section: null })
  })
})

describe('anchorOf', () => {
  it('writes anchors as GitHub and MDX do', () => {
    expect(anchorOf("What's missing?")).toBe('whats-missing')
    expect(anchorOf('c.render(page, props?)')).toBe('crenderpage-props')
    expect(anchorOf('route(spec, handler) / route(spec)')).toBe('routespec-handler--routespec')
    expect(anchorOf('NODE_ENV')).toBe('node_env')
    expect(anchorOf('Évènements')).toBe('évènements')
  })
})

describe('docsRoutes', () => {
  // the routes as an app mounts them, with a renderer standing for createApp()'s
  function mounted(docs: Docs) {
    const app = new Hono()
    app.use(async (c, next) => {
      c.setRenderer(async (_page, props) => c.json(props ?? {}, (props?.status ?? 200) as 200))
      await next()
    })
    app.route('/help', docsRoutes(docs, { title: 'Acme' }))
    return app
  }

  it('opens the first page, renders a page with its title and description, 404 otherwise', async () => {
    const png = new Uint8Array([137, 80, 78, 71])
    const docs = open({ source: staticSource([page('a', 'Getting started'), page('b', 'Billing')], { f1: { type: 'image/png', body: png } }) })
    const app = mounted(docs)
    const first = await app.request('/help')
    expect(first.status).toBe(302)
    expect(first.headers.get('location')).toBe('/help/getting-started')
    const billing = await app.request('/help/billing')
    expect(await billing.json()).toEqual({ title: 'Billing · Acme', description: 'About Billing.' })
    expect((await app.request('/help/nope')).status).toBe(404)
  })

  it('serves the page whose slug is empty at the docs\' address, and slugs that are paths', async () => {
    const tree: SourcePage[] = [{ ...page('a', 'Introduction'), slug: '/' }, page('b', 'Examples', [{ ...page('c', 'Store'), slug: 'examples/store', description: 'A cart.' }])]
    const app = new Hono()
    app.use(async (c, next) => {
      c.setRenderer(async (_page, props) => c.json(props ?? {}, (props?.status ?? 200) as 200))
      await next()
    })
    app.route('/docs', docsRoutes(open({ source: staticSource(tree) }), { title: 'Acme', separator: ' — ' }))
    expect(await (await app.request('/docs')).json()).toEqual({ title: 'Introduction — Acme', description: 'About Introduction.' })
    expect(await (await app.request('/docs/examples/store')).json()).toEqual({ title: 'Store — Acme', description: 'A cart.' })
    const hits = (await (await app.request('/docs/_search?q=introduction', { headers: { accept: 'application/json' } })).json()) as { hits: { href: string }[] }
    expect(hits.hits[0]!.href).toBe('/docs')
  })

  it('serves a Buffer given to staticSource as its own bytes, not its pool', async () => {
    const body = Buffer.from('PNG') // small: a view on Node's shared pool
    const p = { ...page('a', 'Screens'), blocks: [{ id: 'i', type: 'image', indent: 0, fileId: 'f1' }] }
    const res = await mounted(open({ source: staticSource([p], { f1: { type: 'image/png', body } }) })).request('/help/files/f1')
    expect(await res.text()).toBe('PNG')
  })

  it('says its own pages in your words, and describes a page as you do', async () => {
    const app = new Hono()
    app.use(async (c, next) => {
      c.setRenderer(async (_page, props) => c.json(props ?? {}, (props?.status ?? 200) as 200))
      await next()
    })
    const docs = open({ source: staticSource([page('a', 'Démarrer')]) })
    const labels = { notFound: 'Page introuvable', notFoundDescription: "Elle n'existe pas.", search: 'Recherche', docs: 'Documentation', unavailable: 'Pas encore.' }
    app.route('/docs', docsRoutes(docs, { title: 'Acme', separator: ' — ', labels, description: (p) => `Tout sur ${p.title}.` }))
    expect(await (await app.request('/docs/demarrer')).json()).toEqual({ title: 'Démarrer — Acme', description: 'Tout sur Démarrer.' })
    const missing = await app.request('/docs/nope')
    expect(missing.status).toBe(404)
    expect(await missing.json()).toEqual({ title: 'Page introuvable — Acme', description: "Elle n'existe pas.", status: 404 })
    expect(await (await app.request('/docs/_search?q=x')).json()).toEqual({ title: 'Recherche — Acme' })
  })

  it('serves the images of the pages, for a year', async () => {
    const png = new Uint8Array([137, 80, 78, 71])
    const p = { ...page('a', 'Screens'), blocks: [{ id: 'i', type: 'image', indent: 0, fileId: 'f1' }] }
    const app = mounted(open({ source: staticSource([p], { f1: { type: 'image/png', body: png }, f2: { type: 'text/html', body: png } }) }))
    const res = await app.request('/help/files/f1')
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(res.headers.get('cache-control')).toContain('immutable')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(png)
    // only the images of the pages, and only images
    expect((await app.request('/help/files/f2')).status).toBe(404)
  })

  it('answers 503 while the pages are not loaded', async () => {
    const docs = open({ source: { key: 'never', pages: () => new Promise(() => {}), file: async () => null }, wait: 10 })
    const res = await mounted(docs).request('/help/anything')
    expect(res.status).toBe(503)
    expect(res.headers.get('retry-after')).toBe('10')
  })

  it('redirects the old slug of a renamed page, for good', async () => {
    const { state, src } = source('renamed')
    const docs = open({ source: src })
    await docs.current()
    state.pages = [page('a', 'Start here')]
    await docs.refresh()
    const res = await mounted(docs).request('/help/getting-started')
    expect(res.status).toBe(301)
    expect(res.headers.get('location')).toBe('/help/start-here')
  })
})

describe('the view of a page', () => {
  const tree = [
    page('a', 'Start'),
    {
      ...page('b', 'Billing', [page('c', 'Invoices'), page('d', 'Refunds')]),
      blocks: [
        { id: 'h1', type: 'heading', level: 2, indent: 0, text: [{ text: 'Plans' }] },
        { id: 'p1', type: 'paragraph', indent: 0, text: [{ text: 'Pay by card, see ' }, { text: 'Refunds', mention: 'd' }, { text: '.' }] },
        { id: 'h2', type: 'heading', level: 2, indent: 0, text: [{ text: 'Plans' }] },
        { id: 'k1', type: 'code', indent: 0, code: 'acme pay --yearly', language: 'sh' },
      ],
    },
  ]

  it('knows the pages above, before and after, and unique anchors', async () => {
    const snapshot = (await open({ source: staticSource(tree) }).current())!
    const invoices = docView(snapshot, snapshot.pages.get('invoices')!, '/docs')
    expect(invoices.breadcrumbs.map((n) => n.slug)).toEqual(['billing'])
    expect([invoices.prev?.slug, invoices.next?.slug]).toEqual(['billing', 'refunds'])
    const billing = docView(snapshot, snapshot.pages.get('billing')!, '/docs')
    expect(billing.headings.map((h) => h.anchor)).toEqual(['plans', 'plans-1'])
    expect(billing.files).toBe('/docs/files')
  })

  it('draws the body with the components given, the defaults for the others', async () => {
    const snapshot = (await open({ source: staticSource(tree) }).current())!
    const view = docView(snapshot, snapshot.pages.get('billing')!, '/docs')
    const html = renderToStaticMarkup(
      <DocBody view={view} components={{ Code: ({ code, language }) => <pre data-highlighted={language}>{code}</pre> }} />,
    )
    expect(html).toContain('<pre data-highlighted="sh">acme pay --yearly</pre>')
    expect(html).toContain('<h2 id="plans-1">')
    expect(html).toContain('<a href="/docs/refunds">Refunds</a>')
  })

  it('searches the titles, the headings and the text, accents aside', async () => {
    const snapshot = (await open({ source: staticSource(tree) }).current())!
    expect(searchDocs(snapshot, 'refunds').map((h) => h.slug)).toEqual(['refunds', 'billing'])
    const [hit] = searchDocs(snapshot, 'yearly')
    expect(hit).toMatchObject({ slug: 'billing', anchor: 'plans-1' })
    expect(hit!.excerpt).toContain('acme pay --yearly')
    // cut between words
    const long = { ...page('l', 'Long'), blocks: [{ id: 'l1', type: 'paragraph', indent: 0, text: [{ text: `${'lorem ipsum '.repeat(20)}needle ${'dolor sit '.repeat(20)}` }] }] }
    const [cut] = searchDocs((await open({ source: staticSource([long]) }).current())!, 'needle')
    expect(cut!.excerpt).toMatch(/^…(lorem|ipsum) .* (dolor|sit)…$/)
    expect(searchDocs(snapshot, 'STÄRT')[0]!.slug).toBe('start')
    expect(searchDocs(snapshot, 'card nothing')).toEqual([])
  })
})

describe('docs in several languages', () => {
  const fr = (id: string, title: string, extra: Partial<SourcePage> = {}): SourcePage => ({ ...page(id, title), ...extra })
  const FR: SourcePage[] = [fr('a', 'Démarrer', { slug: '/', availableLocales: ['en'] }), fr('b', 'Facturation', { slug: 'billing' }), fr('c', 'Remboursements', { slug: 'refunds' })]
  // what the CMS answers for `?locale=en`: a translation, a stand-in (pending: the source's text), a stale translation
  const EN: SourcePage[] = [
    { ...fr('a', 'Getting started', { slug: '/' }), locale: 'en', availableLocales: ['fr', 'en'], translationStatus: 'auto', translationUpToDate: true },
    { ...fr('b', 'Facturation', { slug: 'billing' }), locale: 'fr', availableLocales: ['fr'], translationStatus: 'pending' },
    { ...fr('c', 'Refunds', { slug: 'refunds' }), locale: 'en', availableLocales: ['fr', 'en'], translationStatus: 'stale', translationUpToDate: false },
  ]
  const bases = { fr: '/docs', en: '/en/docs' }
  const origin = 'https://docs.test'

  function site(en: SourcePage[] = EN) {
    const key = Math.random().toString(36)
    const docs = createLocalizedDocs({ sources: { fr: { ...staticSource(FR), key: `fr-${key}` }, en: { ...staticSource(en), key: `en-${key}`, locale: 'en' } } })
    opened.push(docs.fr, docs.en)
    const app = new Hono()
    // a renderer that draws the page, to read its banner and its head
    app.use(async (c, next) => {
      c.setRenderer(async (el, props) => c.html(renderToStaticMarkup(el as any), (props?.status ?? 200) as 200))
      await next()
    })
    app.route('/docs', docsRoutes(docs.fr, { lang: 'fr', bases, origin, peers: { en: docs.en } }))
    app.route('/en/docs', docsRoutes(docs.en, { lang: 'en', bases, origin, peers: { fr: docs.fr } }))
    return { app, docs }
  }
  const links = (html: string) => [...html.matchAll(/<link rel="(canonical|alternate)"(?: hrefLang="([^"]+)")? href="([^"]+)"/g)].map((m) => (m[1] === 'canonical' ? ['canonical', m[3]] : [m[2], m[3]]))

  it('reads each language by its own source and keeps the other when one fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const calls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url)
      calls.push(u)
      if (u.includes('/pages?')) return Response.json({ rows: [{ id: 'a', hasChildren: false }], nextCursor: null })
      return Response.json({ id: 'a', title: 'T', icon: null, updatedAt: 'x', blocks: { blocks: [] }, ...(u.includes('locale=en') && { locale: 'en', availableLocales: ['fr', 'en'], translationStatus: 'auto', translationUpToDate: false }) })
    })
    const opts = { workspace: 'ws', collection: 'col', apiKey: 'k', url: 'https://cms.test/api' }
    const docs = createLocalizedDocs({ sources: { fr: spuntoCms(opts), en: spuntoCms({ ...opts, locale: 'en' }) } })
    opened.push(docs.fr, docs.en)
    const [f, e] = [await docs.fr.current(), await docs.en.current()]
    // the tree is read once per language without a locale; only the items carry `&locale=`
    expect(calls.filter((u) => u.includes('/pages?')).every((u) => !u.includes('locale'))).toBe(true)
    expect(calls.filter((u) => u.includes('/items/a?version=published')).sort()).toEqual(['https://cms.test/api/workspaces/ws/items/a?version=published', 'https://cms.test/api/workspaces/ws/items/a?version=published&locale=en'])
    expect(f!.pages.get('t')).not.toHaveProperty('locale')
    expect(e!.pages.get('t')).toMatchObject({ locale: 'en', availableLocales: ['fr', 'en'], translationStatus: 'auto', translationUpToDate: false })
    expect(e!.locale).toBe('en')
    // the English read fails: its previous pages stay, French is not touched
    vi.mocked(globalThis.fetch).mockRejectedValue(new Error('down'))
    await docs.en.refresh()
    expect((await docs.en.current())!.pages.has('t')).toBe(true)
  })

  it('serves the translation of a page as it is, without a banner, canonical on itself', async () => {
    const { app } = site()
    const html = await (await app.request('/en/docs')).text()
    expect(html).toContain('Getting started')
    expect(html).not.toContain('class="boiler-docs-notice"')
    expect(links(html)).toEqual([['canonical', 'https://docs.test/en/docs'], ['fr', 'https://docs.test/docs'], ['en', 'https://docs.test/en/docs'], ['x-default', 'https://docs.test/docs']])
  })

  it('falls back to the French page, with a banner and the French page as canonical, never a 404', async () => {
    const { app } = site()
    const res = await app.request('/en/docs/billing')
    expect(res.status).toBe(200)
    const html = await res.text()
    expect(html).toContain('This page is not yet translated — showing the French version')
    expect(html).toContain('<a href="/docs/billing">Read the French page</a>')
    expect(html).toContain('About Facturation.')
    expect(links(html)).toEqual([['canonical', 'https://docs.test/docs/billing'], ['fr', 'https://docs.test/docs/billing'], ['x-default', 'https://docs.test/docs/billing']])
  })

  it('falls back when the English read has not kept the page (or nothing at all)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const key = Math.random().toString(36)
    const broken: DocsSource = { key: `en-${key}`, locale: 'en', pages: async () => { throw new Error('down') }, file: async () => null }
    const docs = { fr: open({ source: { ...staticSource(FR), key: `fr-${key}` } }), en: open({ source: broken, wait: 20 }) }
    const app = new Hono()
    app.use(async (c, next) => {
      c.setRenderer(async (el, props) => c.html(renderToStaticMarkup(el as any), (props?.status ?? 200) as 200))
      await next()
    })
    app.route('/en/docs', docsRoutes(docs.en, { lang: 'en', bases, peers: { fr: docs.fr } }))
    const res = await app.request('/en/docs/refunds')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('not yet translated')
    // the tree and the search are the French ones, under /en/docs
    expect(await (await app.request('/en/docs/_search?q=factu', { headers: { accept: 'application/json' } })).json()).toMatchObject({ hits: [{ slug: 'billing', href: '/en/docs/billing' }] })
  })

  it('is a 404 only when neither language has the page, in both languages', async () => {
    const { app } = site()
    expect((await app.request('/en/docs/nope')).status).toBe(404)
    expect((await app.request('/docs/nope')).status).toBe(404)
    expect((await app.request('/en/docs/nope')).headers.get('content-type')).toContain('html')
    expect(await (await app.request('/en/docs/nope')).text()).toContain('Page not found')
  })

  it('says discreetly that a translation may be out of date, and keeps its own canonical', async () => {
    const { app } = site()
    const html = await (await app.request('/en/docs/refunds')).text()
    expect(html).toContain('data-kind="outdated"')
    expect(html).toContain('This translation may be out of date')
    expect(html).not.toContain('not yet translated')
    expect(links(html)[0]).toEqual(['canonical', 'https://docs.test/en/docs/refunds'])
  })

  it('announces English from the French page only when it exists', async () => {
    const { app } = site()
    // « Démarrer » says it has an English page; the French « Facturation » has none, and its English is a stand-in
    expect(links(await (await app.request('/docs')).text())).toEqual([['canonical', 'https://docs.test/docs'], ['fr', 'https://docs.test/docs'], ['en', 'https://docs.test/en/docs'], ['x-default', 'https://docs.test/docs']])
    expect(links(await (await app.request('/docs/billing')).text())).toEqual([['canonical', 'https://docs.test/docs/billing'], ['fr', 'https://docs.test/docs/billing'], ['x-default', 'https://docs.test/docs/billing']])
    // « Remboursements » says nothing of English, but the English docs have its translation: that is enough
    expect(links(await (await app.request('/docs/refunds')).text()).map((l) => l[0])).toContain('en')
  })

  it('does not change a thing without a language', async () => {
    const docs = open({ source: staticSource(FR) })
    const app = new Hono()
    app.use(async (c, next) => {
      c.setRenderer(async (el, props) => c.html(`${JSON.stringify(props)}${renderToStaticMarkup(el as any)}`, (props?.status ?? 200) as 200))
      await next()
    })
    app.route('/docs', docsRoutes(docs))
    const html = await (await app.request('/docs/billing')).text()
    expect(html.startsWith('{"title":"Facturation","description":"About Facturation."}')).toBe(true)
    expect(html).not.toMatch(/<link|hreflang|class="boiler-docs-notice"/i)
    expect(docHref('/docs', { slug: 'billing' })).toBe('/docs/billing')
    expect(docHref('/docs', { slug: '' })).toBe('/docs')
    const snapshot = (await docs.current())!
    expect(snapshot.pages.get('billing')).not.toHaveProperty('locale')
    expect(docView(snapshot, snapshot.pages.get('billing')!, '/docs')).not.toHaveProperty('notice')
  })

  it('writes the labels in your words, and mounts anywhere with `base`', async () => {
    const key = Math.random().toString(36)
    const docs = { fr: open({ source: { ...staticSource(FR), key: `fr-${key}` } }), en: open({ source: { ...staticSource(EN), key: `en-${key}`, locale: 'en' } }) }
    const app = new Hono()
    app.use(async (c, next) => {
      c.setRenderer(async (el, props) => c.html(renderToStaticMarkup(el as any), (props?.status ?? 200) as 200))
      await next()
    })
    // behind a proxy that strips `/en`: the routes are told where they are
    app.route('/', docsRoutes(docs.en, { lang: 'en', base: '/en/docs', bases, peers: { fr: docs.fr }, labels: { notTranslated: 'Pas encore traduit ({language})', notTranslatedLink: 'Voir' } }))
    const html = await (await app.request('/billing')).text()
    expect(html).toContain('Pas encore traduit (French)')
    expect(html).toContain('<a href="/docs/billing">Voir</a>')
    expect(html).toContain('href="/en/docs/refunds"')
  })

  it('knows the pairs of a sitemap, and docHref by language', async () => {
    const { docs } = site()
    const [f, e] = [(await docs.fr.current())!, await docs.en.current()]
    const entries = docSitemap(f, { bases, origin, translations: { en: e } })
    const en = (loc: string) => entries.find((x) => x.loc === loc)
    // translated: both addresses, each listing the other
    expect(en('https://docs.test/docs')!.alternates.map((a) => a.hreflang)).toEqual(['fr', 'en', 'x-default'])
    expect(en('https://docs.test/en/docs')!.alternates).toEqual(en('https://docs.test/docs')!.alternates)
    // a stand-in is not a page of its own: one address, no alternates
    expect(en('https://docs.test/en/docs/billing')).toBeUndefined()
    expect(en('https://docs.test/docs/billing')!.alternates).toEqual([])
    expect(docHref(bases, { slug: 'billing' }, 'en')).toBe('/en/docs/billing')
    expect(docAlternates({ slug: '' }, { lang: 'en', bases, origin, untranslated: true }).canonical).toBe('https://docs.test/docs')
  })
})
