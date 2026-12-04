import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDocs, type Docs, type DocsSource, docsRoutes, type SourcePage, slugify, staticSource } from '../src/docs'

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
