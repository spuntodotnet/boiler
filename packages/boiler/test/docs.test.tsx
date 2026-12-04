import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createDocs, DocBody, type Docs, type DocsSource, docsRoutes, docView, searchDocs, type SourcePage, slugify, staticSource } from '../src/docs'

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
    expect(billing.headings.map((h) => h.anchor)).toEqual(['plans', 'plans-2'])
    expect(billing.files).toBe('/docs/files')
  })

  it('draws the body with the components given, the defaults for the others', async () => {
    const snapshot = (await open({ source: staticSource(tree) }).current())!
    const view = docView(snapshot, snapshot.pages.get('billing')!, '/docs')
    const html = renderToStaticMarkup(
      <DocBody view={view} components={{ Code: ({ code, language }) => <pre data-highlighted={language}>{code}</pre> }} />,
    )
    expect(html).toContain('<pre data-highlighted="sh">acme pay --yearly</pre>')
    expect(html).toContain('<h2 id="plans-2">')
    expect(html).toContain('<a href="/docs/refunds">Refunds</a>')
  })

  it('searches the titles, the headings and the text, accents aside', async () => {
    const snapshot = (await open({ source: staticSource(tree) }).current())!
    expect(searchDocs(snapshot, 'refunds').map((h) => h.slug)).toEqual(['refunds', 'billing'])
    const [hit] = searchDocs(snapshot, 'yearly')
    expect(hit).toMatchObject({ slug: 'billing', anchor: 'plans-2' })
    expect(hit!.excerpt).toContain('acme pay --yearly')
    // cut between words
    const long = { ...page('l', 'Long'), blocks: [{ id: 'l1', type: 'paragraph', indent: 0, text: [{ text: `${'lorem ipsum '.repeat(20)}needle ${'dolor sit '.repeat(20)}` }] }] }
    const [cut] = searchDocs((await open({ source: staticSource([long]) }).current())!, 'needle')
    expect(cut!.excerpt).toMatch(/^…(lorem|ipsum) .* (dolor|sit)…$/)
    expect(searchDocs(snapshot, 'STÄRT')[0]!.slug).toBe('start')
    expect(searchDocs(snapshot, 'card nothing')).toEqual([])
  })
})
