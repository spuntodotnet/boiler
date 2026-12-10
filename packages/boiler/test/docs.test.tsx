import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { anchorOf, createDocs, DocBody, type Docs, type DocsSource, docSections, docsRoutes, docView, searchDocs, type SourcePage, slugify, spuntoCms, staticSource } from '../src/docs'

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
