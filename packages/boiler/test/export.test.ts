import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { exportStatic, links, unexported } from '../src/export'
import { staticPayload } from '../src/runtime/request'

// A build as `vite build` leaves it, whose server entry answers from a table: path → [status, type, body, headers].
type Answer = [number, string, string, Record<string, string>?]
function fakeBuild(routes: { method: string; path: string }[], answers: Record<string, Answer>) {
  const dist = mkdtempSync(path.join(tmpdir(), 'boiler-export-'))
  mkdirSync(path.join(dist, 'rsc'))
  mkdirSync(path.join(dist, 'client', 'assets'), { recursive: true })
  writeFileSync(
    path.join(dist, 'rsc', 'index.js'),
    `const answers = ${JSON.stringify(answers)}
export default {
  routes: ${JSON.stringify(routes)},
  prerender(request) {
    const url = new URL(request.url)
    const rsc = url.searchParams.has('__rsc')
    const [status, type, body, headers] = answers[url.pathname] ?? [404, 'text/html', '<h1>Not found</h1>']
    if (rsc && type.startsWith('text/html') && !body.includes('<iframe')) return new Response('0:payload of ' + url.pathname, { status, headers: { 'content-type': 'text/x-component' } })
    return new Response(body, { status, headers: { 'content-type': type, ...headers } })
  },
}`,
  )
  writeFileSync(path.join(dist, 'client', 'assets', 'index-abc.js'), 'console.log(1)')
  writeFileSync(path.join(dist, 'client', 'assets', 'index-abc.js.br'), 'compressed')
  writeFileSync(path.join(dist, 'client', 'robots.txt'), 'User-agent: *')
  return dist
}

const run = (dist: string, options: Partial<Parameters<typeof exportStatic>[0]> = {}) =>
  exportStatic({
    client: path.join(dist, 'client'),
    rsc: path.join(dist, 'rsc'),
    out: path.join(dist, 'static'),
    reload: [],
    actions: [],
    ...options,
  })

const html = (body: string): Answer => [200, 'text/html; charset=UTF-8', `<html><body>${body}</body></html>`]

describe('static export', () => {
  it("writes each page's HTML and payload, the other routes, the client's files and 404.html", async () => {
    const dist = fakeBuild(
      [
        { method: 'ALL', path: '*' },
        { method: 'GET', path: '/' },
        { method: 'GET', path: '/docs/:slug' },
        { method: 'GET', path: '/search.json' },
        { method: 'GET', path: '/robots.txt' },
      ],
      {
        '/': html('<a href="/docs/a">A</a> <a href="https://elsewhere.com/x">out</a> <a href="/app/login">app</a>'),
        '/docs/a': html('<a href="/docs/b?x=1#top">B</a> <a href="/">home</a>'),
        '/docs/b': html('<a href="./a">A</a>'),
        '/docs/c': html('unlinked'),
        '/search.json': [200, 'application/json', '[]'],
        '/robots.txt': [200, 'text/plain', 'from the app'],
      },
    )
    const { pages } = await run(dist, { paths: async () => ['/docs/c'], reload: ['/app'] })
    expect(pages).toBe(5)
    const out = path.join(dist, 'static')
    const read = (file: string) => readFileSync(path.join(out, file), 'utf8')
    expect(read('index.html')).toContain('href="/docs/a"')
    expect(read('index.rsc.txt')).toBe('0:payload of /')
    expect(read('docs/b.html')).toContain('./a')
    expect(read('docs/c.rsc.txt')).toBe('0:payload of /docs/c')
    expect(read('search.json')).toBe('[]')
    expect(read('robots.txt')).toBe('User-agent: *') // public/ wins, as with `boiler start`
    expect(read('404.html')).toContain('Not found')
    expect(readdirSync(path.join(out, 'assets'))).toEqual(['index-abc.js']) // not the .br
  })

  it("says, all at once, what needs a server, and leaves no half site", async () => {
    const dist = fakeBuild(
      [
        { method: 'GET', path: '/' },
        { method: 'POST', path: '/api/subscribe' },
        { method: 'GET', path: '/articles/:slug' },
        { method: 'GET', path: '/old' },
        { method: 'GET', path: '/session' },
      ],
      {
        '/': html('<a href="/missing">?</a> <a href="/api">api</a> <a href="/api/x">x</a>'),
        '/old': [301, 'text/plain', '', { location: '/' }],
        '/session': [200, 'text/html', 'hi', { 'set-cookie': 'id=1' }],
        '/api': [200, 'application/json', '{}'],
        '/api/x': [200, 'application/json', '{}'],
      },
    )
    const error = await run(dist, { actions: ['src/actions.ts'] }).catch((e: Error) => e)
    expect(error).toBeInstanceOf(Error)
    const message = (error as Error).message
    expect(message).toContain('src/actions.ts: server actions')
    expect(message).toContain('POST /api/subscribe: a static host only answers GET')
    expect(message).toContain('GET /articles/:slug: no page of it exported')
    expect(message).toContain('/old: redirects to /')
    expect(message).toContain('/session: sets a cookie')
    expect(message).toContain('/missing (a link of /): answers 404')
    expect(message).toContain('/api/x (a link of /): /api/x would be a file and a folder at once')
    expect(existsSync(path.join(dist, 'static'))).toBe(false)
  })

  it('writes no payload for an HTML page of its own (not c.render)', async () => {
    const dist = fakeBuild([{ method: 'GET', path: '/api/docs' }], { '/api/docs': html('<iframe></iframe>') })
    await run(dist)
    expect(readdirSync(path.join(dist, 'static', 'api'))).toEqual(['docs.html'])
  })
})

describe('static names', () => {
  it("puts a page's payload next to its HTML", () => {
    expect(staticPayload('/')).toBe('/index.rsc.txt')
    expect(staticPayload('/docs/')).toBe('/docs/index.rsc.txt')
    expect(staticPayload('/docs/api')).toBe('/docs/api.rsc.txt')
  })

  it("reads a page's same-origin links", () => {
    expect(links('<a class="x" href="b?q=1&amp;r=2#h">b</a><a href="/c">c</a><a href="mailto:x@y.z">m</a>', '/docs/a')).toEqual([
      '/docs/b',
      '/c',
    ])
  })

  it("matches the exported paths with the dynamic routes as Hono does", () => {
    expect(unexported(['/docs/:slug', '/blog/:year{[0-9]+}/:slug', '/files/*'], ['/docs/a', '/blog/x/y'])).toEqual([
      '/blog/:year{[0-9]+}/:slug',
      '/files/*',
    ])
  })
})
