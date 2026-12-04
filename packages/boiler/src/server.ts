// `@spunto/boiler/server`: the production build (`vite build`'s dist/) as a `fetch` handler, to serve it from a
// server of your own — `boiler start` is this handler under `@hono/node-server`.
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export type BuildOptions = {
  /** the build's folder, `dist` (relative to the working directory) by default */
  dist?: string
}

export type Build = {
  /**
   * Answers a request: a file of `dist/client` (GET, HEAD), or the app. `env` reaches the app as `c.env`: what the
   * host server passes it (Hono's `Bindings`).
   */
  fetch: (request: Request, env?: unknown) => Promise<Response>
}

/** Loads the build: React in production mode, stack traces through the server builds' source maps. */
export async function loadBuild(options: BuildOptions = {}): Promise<Build> {
  // The server build picks React's development or production flavour at run
  // time: without this it would take the development one, whose RSC payload the
  // browser's production React refuses to read.
  process.env.NODE_ENV ??= 'production'
  // Stack traces through the build's source maps (`serverSourcemaps`): your
  // files and lines, not the bundle's.
  process.setSourceMapsEnabled(true)

  const dist = path.resolve(options.dist ?? 'dist')
  const { default: server } = await import(pathToFileURL(path.join(dist, 'rsc/index.js')).href)
  // Fingerprinted files (the build's `assetsDir`) never change under their name: kept a year. The others (`public/`)
  // are revalidated. A build from before 0.6 doesn't say where they are: no long cache.
  const assets: string | undefined = server.assets
  const statics = serveStatic({ root: path.relative(process.cwd(), path.join(dist, 'client')) })

  const app = new Hono()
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
