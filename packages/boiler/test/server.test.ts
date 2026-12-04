import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Duplex } from 'node:stream'
import { brotliCompressSync, createBrotliDecompress, createGunzip } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { type Build, loadBuild, negotiate } from '../src/server'

// A build as `vite build` leaves it: the server entry (its `assets` prefix) and the client files.
function fakeBuild(assets?: string) {
  const dist = mkdtempSync(path.join(tmpdir(), 'boiler-build-'))
  mkdirSync(path.join(dist, 'rsc'))
  mkdirSync(path.join(dist, 'client', 'assets'), { recursive: true })
  const prefix = assets ? `, assets: ${JSON.stringify(assets)}` : ''
  writeFileSync(path.join(dist, 'rsc', 'index.js'), `export default { fetch: (req, env) => new Response('page ' + JSON.stringify(env ?? null))${prefix} }`)
  writeFileSync(path.join(dist, 'client', 'assets', 'index-abc123.css'), 'body{}')
  writeFileSync(path.join(dist, 'client', 'robots.txt'), 'User-agent: *')
  return dist
}

describe('loadBuild', () => {
  it('keeps fingerprinted files a year, not the others, and hands the rest to the app with env', async () => {
    const build = await loadBuild({ dist: fakeBuild('/assets/') })
    const css = await build.fetch(new Request('http://x/assets/index-abc123.css'))
    expect(css.status).toBe(200)
    expect(css.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    const robots = await build.fetch(new Request('http://x/robots.txt'))
    expect(robots.status).toBe(200)
    expect(robots.headers.get('cache-control')).toBeNull()
    const page = await build.fetch(new Request('http://x/'), { user: 'ada' })
    expect(await page.text()).toBe('page {"user":"ada"}')
    expect(page.headers.get('cache-control')).toBeNull()
  })

  it('a build from before 0.6 (no assets prefix) is served without a long cache', async () => {
    const build = await loadBuild({ dist: fakeBuild() })
    const css = await build.fetch(new Request('http://x/assets/index-abc123.css'))
    expect(css.status).toBe(200)
    expect(css.headers.get('cache-control')).toBeNull()
  })
})

// An app whose answers stand for each case: a streamed page, a small one, an image, an event stream.
function appBuild() {
  const dist = fakeBuild('/assets/')
  writeFileSync(
    path.join(dist, 'rsc', 'index.js'),
    `const page = 'x'.repeat(4000)
export default { assets: '/assets/', fetch(req) {
  const { pathname } = new URL(req.url)
  const html = { 'content-type': 'text/html;charset=utf-8' }
  if (pathname === '/streamed') {
    const enc = new TextEncoder()
    return new Response(new ReadableStream({ async start(c) {
      c.enqueue(enc.encode('<p>shell</p>' + page))
      await new Promise((r) => setTimeout(r, 400))
      c.enqueue(enc.encode('<p>later</p>'))
      c.close()
    } }), { headers: html })
  }
  if (pathname === '/small') return new Response('<p>hi</p>', { headers: { ...html, 'content-length': '9' } })
  if (pathname === '/image') return new Response(page, { headers: { 'content-type': 'image/png' } })
  if (pathname === '/events') return new Response(page, { headers: { 'content-type': 'text/event-stream' } })
  if (pathname === '/as-is') return new Response(page, { headers: { ...html, 'cache-control': 'no-transform' } })
  return new Response(page, { headers: html })
} }`,
  )
  const js = 'console.log(1);'.repeat(200)
  writeFileSync(path.join(dist, 'client', 'assets', 'app-abc123.js'), js)
  writeFileSync(path.join(dist, 'client', 'assets', 'app-abc123.js.br'), brotliCompressSync(js))
  return dist
}

const get = (build: Build, path: string, encoding = 'gzip, deflate, br, zstd') =>
  build.fetch(new Request(`http://x${path}`, { headers: { 'accept-encoding': encoding } }))

describe('compression', () => {
  it('takes brotli, else gzip, as accept-encoding says', () => {
    expect(negotiate('gzip, deflate, br, zstd')).toBe('br')
    expect(negotiate('gzip')).toBe('gzip')
    expect(negotiate('br;q=0, gzip;q=0.8')).toBe('gzip')
    expect(negotiate('*')).toBe('br')
    expect(negotiate('identity')).toBeUndefined()
    expect(negotiate(undefined)).toBeUndefined()
  })

  it('compresses a page as it streams: the shell before the slow part is ready', async () => {
    const build = await loadBuild({ dist: appBuild() })
    for (const [encoding, format] of [['br', 'brotli'], ['gzip', 'gzip']] as const) {
      const started = Date.now()
      const res = await get(build, '/streamed', encoding)
      expect(res.headers.get('content-encoding')).toBe(encoding)
      expect(res.headers.get('vary')).toBe('accept-encoding')
      const reader = res.body!.pipeThrough(decompressor(format)).getReader()
      const decoder = new TextDecoder()
      const first = await reader.read()
      expect(decoder.decode(first.value, { stream: true })).toContain('<p>shell</p>')
      expect(Date.now() - started).toBeLessThan(300)
      let rest = ''
      for (let r = await reader.read(); !r.done; r = await reader.read()) rest += decoder.decode(r.value, { stream: true })
      expect(rest).toContain('<p>later</p>')
    }
  })

  it('sends the build files precompressed, the others compressed on the fly', async () => {
    const build = await loadBuild({ dist: appBuild() })
    const js = await get(build, '/assets/app-abc123.js')
    expect(js.headers.get('content-encoding')).toBe('br')
    expect(js.headers.get('content-length')).not.toBe(String('console.log(1);'.length * 200))
    expect(js.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    const gzip = await get(build, '/assets/app-abc123.js', 'gzip')
    expect(gzip.headers.get('content-encoding')).toBe('gzip') // no .gz: on the fly
    expect(gzip.headers.get('content-length')).toBeNull()
    expect(await new Response(gzip.body!.pipeThrough(new DecompressionStream('gzip'))).text()).toBe(
      'console.log(1);'.repeat(200),
    )
    const plain = await get(build, '/assets/app-abc123.js', 'identity')
    expect(plain.headers.get('content-encoding')).toBeNull()
    expect(plain.headers.get('vary')?.toLowerCase()).toBe('accept-encoding')
  })

  it('leaves alone small answers, images, event streams, no-transform, and compress: false', async () => {
    const build = await loadBuild({ dist: appBuild() })
    for (const path of ['/small', '/image', '/events', '/as-is', '/robots.txt'])
      expect((await get(build, path)).headers.get('content-encoding'), path).toBeNull()
    const off = await loadBuild({ dist: appBuild(), compress: false })
    expect((await get(off, '/')).headers.get('content-encoding')).toBeNull()
    expect((await get(off, '/assets/app-abc123.js')).headers.get('content-encoding')).toBeNull()
  })
})

// brotli has no DecompressionStream in every Node: node:zlib's, as a web stream
function decompressor(format: 'brotli' | 'gzip'): ReadableWritablePair<Uint8Array, Uint8Array> {
  const zlib = format === 'brotli' ? createBrotliDecompress() : createGunzip()
  return Duplex.toWeb(zlib) as ReadableWritablePair<Uint8Array, Uint8Array>
}
