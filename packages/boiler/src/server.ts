// `@spunto/boiler/server`: the production build (`vite build`'s dist/) as a `fetch` handler, to serve it from a
// server of your own — `boiler start` is this handler under `@hono/node-server`.
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono, type MiddlewareHandler } from 'hono'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { constants, createBrotliCompress, createGzip } from 'node:zlib'

export type BuildOptions = {
  /** the build's folder, `dist` (relative to the working directory) by default */
  dist?: string
  /**
   * Compresses what it answers (brotli or gzip, as the browser accepts): the build's files from their `.br` / `.gz`
   * written by `vite build`, the pages and the rest as they stream. On by default; `false` if something in front of
   * it already compresses.
   */
  compress?: boolean
}

export type Build = {
  /**
   * Answers a request: a file of `dist/client` (GET, HEAD), or the app. `env` reaches the app as `c.env`: what the
   * host server passes it (Hono's `Bindings`).
   */
  fetch: (request: Request, env?: unknown) => Promise<Response>
}

/**
 * Loads the build: React in production mode (`NODE_ENV=production` if unset, for the whole process), stack traces
 * through the server builds' source maps.
 */
export async function loadBuild(options: BuildOptions = {}): Promise<Build> {
  // The server build picks React's development or production flavour at run
  // time: without this it would take the development one, whose RSC payload the
  // browser's production React refuses to read. It is the process's variable:
  // the host server sees it too, so set it yourself if it must differ.
  process.env.NODE_ENV ??= 'production'
  // Stack traces through the build's source maps (`serverSourcemaps`): your
  // files and lines, not the bundle's.
  process.setSourceMapsEnabled(true)

  const dist = path.resolve(options.dist ?? 'dist')
  const { default: server } = await import(pathToFileURL(path.join(dist, 'rsc/index.js')).href)
  // Fingerprinted files (the build's `assetsDir`) never change under their name: kept a year. The others (`public/`)
  // are revalidated. A build from before 0.6 doesn't say where they are: no long cache.
  const assets: string | undefined = server.assets
  const statics = serveStatic({
    root: path.relative(process.cwd(), path.join(dist, 'client')),
    precompressed: options.compress !== false,
  })

  const app = new Hono()
  if (options.compress !== false) app.use(compress)
  // set on the response once it exists: serveStatic's `onFound` runs after it in @hono/node-server 2
  if (assets)
    app.use(`${assets}*`, async (c, next) => {
      await next()
      if (c.res.ok) c.res.headers.set('cache-control', 'public, max-age=31536000, immutable')
    })
  app.on(['GET', 'HEAD'], '*', statics)
  app.all('*', (c) => server.fetch(c.req.raw, c.env))
  return { fetch: async (request, env) => app.fetch(request, env) }
}

// What is worth compressing: text, the RSC payload (text/x-component), JSON, JavaScript, SVG. Not an event stream:
// each event must reach the browser when it is sent, which proxies compressing it tend to forget.
const COMPRESSIBLE = /^\s*(text\/(?!event-stream)|application\/(json|javascript|xml|wasm|manifest\+json)|image\/svg\+xml|[^;\s]+\+(json|xml))/i

/** brotli, or gzip, if the request's `accept-encoding` takes it (q-values read: `br;q=0` refuses brotli). */
export function negotiate(accept: string | undefined): 'br' | 'gzip' | undefined {
  const q = new Map<string, number>()
  for (const part of (accept ?? '').toLowerCase().split(',')) {
    const [name, ...params] = part.split(';').map((s) => s.trim())
    const value = params.find((p) => p.startsWith('q='))
    if (name) q.set(name, value ? Number(value.slice(2)) : 1)
  }
  const takes = (encoding: string) => (q.get(encoding) ?? q.get('*') ?? 0) > 0
  return takes('br') ? 'br' : takes('gzip') ? 'gzip' : undefined
}

// Compresses the response on its way out, unless it already is (a `.br` file) or says not to (`no-transform`).
const compress: MiddlewareHandler = async (c, next) => {
  await next()
  const res = c.res
  if (
    c.req.method === 'HEAD' ||
    !res.body ||
    res.status === 204 ||
    res.status === 206 ||
    res.status === 304 ||
    res.headers.has('content-encoding') ||
    !COMPRESSIBLE.test(res.headers.get('content-type') ?? '') ||
    /\bno-transform\b/i.test(res.headers.get('cache-control') ?? '') ||
    Number(res.headers.get('content-length') ?? Infinity) < 1024 // a packet anyway
  )
    return
  const encoding = negotiate(c.req.header('accept-encoding'))
  c.res = new Response(encoding ? compressStream(res.body, encoding) : res.body, res)
  c.res.headers.append('vary', 'accept-encoding')
  if (!encoding) return
  c.res.headers.delete('content-length')
  c.res.headers.set('content-encoding', encoding)
}

// A streamed page must stay streamed: a compressor keeps what it is given until it has enough to compress well,
// which would hold the shell of the page until its slowest part is ready. What came in is flushed as soon as the
// stream pauses (the next turn of the event loop): the chunks React writes together are compressed together.
// Brotli at quality 5 with a 256 kB window (the default, 4 MB, is allocated for every response: it tripled the
// cost): about gzip's CPU, a smaller output. Quality 11, the maximum, is for the build's files.
function compressStream(body: ReadableStream<Uint8Array>, encoding: 'br' | 'gzip'): ReadableStream<Uint8Array> {
  const zlib =
    encoding === 'br'
      ? createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_LGWIN]: 18 } })
      : createGzip()
  const flushKind = encoding === 'br' ? constants.BROTLI_OPERATION_FLUSH : constants.Z_SYNC_FLUSH
  let flushing: NodeJS.Immediate | undefined
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      start(controller) {
        zlib.on('data', (chunk: Buffer) => {
          try {
            controller.enqueue(new Uint8Array(chunk))
          } catch {
            zlib.destroy() // the response is closed already: nobody to send it to
          }
        })
        zlib.on('error', (error) => controller.error(error))
      },
      transform(chunk) {
        zlib.write(chunk)
        flushing ??= setImmediate(() => {
          flushing = undefined
          zlib.flush(flushKind)
        })
      },
      flush() {
        clearImmediate(flushing)
        return new Promise((resolve, reject) => {
          zlib.once('end', resolve).once('error', reject).end()
        })
      },
      // the client went away, or the body failed: the compressor goes too
      cancel() {
        clearImmediate(flushing)
        zlib.destroy()
      },
    } as Transformer<Uint8Array, Uint8Array>), // `cancel`: Node has it, TypeScript's DOM types not yet
  )
}
