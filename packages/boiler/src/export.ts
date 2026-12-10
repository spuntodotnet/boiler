// The static export (`boiler({ export })`), at the end of `vite build`: the app rendered to files that any static host
// serves — each page's HTML and its RSC payload next to it (the browser fetches it to navigate), the routes that
// aren't pages (robots.txt, a sitemap, a JSON), the client's files and a 404.html. What can't work without a server
// stops the build, all of it said at once, rather than a site that breaks once deployed.
import { TrieRouter } from 'hono/router/trie-router'
import { cp, mkdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { staticPage, staticPayload } from './runtime/request.js'

export type ExportOptions = {
  /**
   * Paths to render besides the app's GET routes without parameters (exported anyway) and the pages their links
   * lead to: those of a dynamic route that no page links to. A list, or a function that returns it.
   */
  paths?: string[] | (() => string[] | Promise<string[]>)
  /** Follows the links of each page to the app's other pages. On by default. */
  crawl?: boolean
  /** Where the files go: `static` next to the build's `client`, `rsc` and `ssr` (`dist/static`) by default. */
  outDir?: string
  /**
   * The site's address once deployed (`https://docs.example.com`), `http://localhost` by default. Every path is
   * rendered as a request to it, so `c.req.url` says it (a sitemap's or an `og:image`'s absolute address), and what
   * the pages point to at it — an absolute link, a `<link href>`, an `og:image` — is the site's own: exported too.
   */
  origin?: string
}

type Route = { method: string; path: string }
type Server = { routes?: Route[]; prerender?: (request: Request) => Promise<Response> }

// Requests are made to this origin unless the app names its own (`origin`): the app sees it in `c.req.url`.
const ORIGIN = 'http://localhost'
// A path no app serves, for its not-found page: 404.html.
const NOT_FOUND = '/__boiler/not-found'
// What `vite build` compressed in the client's folder (vite.ts): a static host compresses by itself.
const PRECOMPRESSED = /\.(js|mjs|css|html|svg|json|txt|xml|webmanifest|wasm)\.(br|gz)$/

const dynamic = (route: string) => /[:*]/.test(route)

/** The app's routes that a static host can't serve (not a GET), and its GET routes split into static and dynamic. */
export function readRoutes(routes: Route[]) {
  const problems: string[] = []
  const paths: string[] = []
  const patterns: string[] = []
  for (const { method, path } of routes) {
    if (method === 'ALL') continue // a middleware (`app.use`): whatever it does happens at build time
    if (method !== 'GET') problems.push(`${method} ${path}: a static host only answers GET`)
    else if (dynamic(path)) patterns.push(path)
    else paths.push(path)
  }
  return { problems, paths: [...new Set(paths)], patterns: [...new Set(patterns)] }
}

/** The dynamic routes of which no page was exported: nobody asked for one, through `paths` or a link. */
export function unexported(patterns: string[], exported: string[]) {
  return patterns.filter((pattern) => {
    const router = new TrieRouter<true>()
    router.add('GET', pattern, true)
    return !exported.some((p) => router.match('GET', p)[0].length > 0)
  })
}

/**
 * What a page points to on its own site, as paths without their query or #hash: its links (`<a href>`), its images
 * (`<img src>`), what its head links to (`<link href>`: a canonical, an alternate, an icon) and the absolute addresses
 * of its `<meta>` (`og:image`, `twitter:image`) — a `content` is text unless it is a URL of the site.
 */
export function links(html: string, page: string, origin = ORIGIN): string[] {
  const found = new Set<string>()
  const add = (href: string) => {
    const url = new URL(href.replaceAll('&amp;', '&'), origin + page)
    if (url.origin === origin && /^https?:$/.test(url.protocol)) found.add(url.pathname)
  }
  for (const [, href] of html.matchAll(/<(?:a|link)\s[^>]*?\bhref="([^"]*)"/g)) add(href!)
  for (const [, src] of html.matchAll(/<img\s[^>]*?\bsrc="([^"]*)"/g)) add(src!)
  for (const [, content] of html.matchAll(/<meta\s[^>]*?\bcontent="([^"]*)"/g)) if (content!.startsWith(`${origin}/`)) add(content!)
  return [...found]
}

const isFile = (file: string) =>
  stat(file).then(
    (s) => s.isFile(),
    () => false,
  )

export async function exportStatic(options: ExportOptions & {
  /** the build's folders */
  client: string
  rsc: string
  out: string
  /** `boiler({ reload })`: another server's paths, never followed */
  reload: string[]
  /** the modules of the app's server actions, if any */
  actions: string[]
}) {
  process.env.NODE_ENV ??= 'production' // as `loadBuild()`: the server build's React in production mode
  const origin = options.origin ? new URL(options.origin).origin : ORIGIN
  const server: Server = (await import(pathToFileURL(path.join(options.rsc, 'index.js')).href)).default
  if (!server.prerender) throw new Error('boiler: the server build has no prerender(): build it with this version')

  const routes = readRoutes(server.routes ?? [])
  const problems = [
    ...options.actions.map((module) => `${module}: server actions run on the server — post to an API of another one`),
    ...routes.problems,
  ]
  const listed = typeof options.paths === 'function' ? await options.paths() : (options.paths ?? [])
  // where each path was found: a link from a page, or `undefined` (a route, `paths`)
  const queue = new Map<string, string | undefined>()
  for (const p of [...routes.paths, ...listed]) queue.set(new URL(p, origin).pathname, undefined)
  const reloads = (p: string) => options.reload.some((r) => p === r || p.startsWith(`${r}/`))

  await rm(options.out, { recursive: true, force: true })
  // The client's files (its scripts, its CSS, public/), without the `.br` / `.gz` written for `boiler start`.
  await cp(options.client, options.out, { recursive: true, filter: (file) => !PRECOMPRESSED.test(file) })
  const written = new Set<string>()
  const write = async (name: string, content: string | Uint8Array, where: string) => {
    if (written.has(name)) return problems.push(`${where}: its file, ${name}, was written already by another path`)
    written.add(name)
    const file = path.join(options.out, name)
    try {
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, content)
    } catch (error) {
      // `/api/articles` answered, then `/api/articles/hello`: a file and a folder can't have one name
      if (!['EEXIST', 'ENOTDIR', 'EISDIR'].includes((error as NodeJS.ErrnoException).code!)) throw error
      problems.push(`${where}: ${name} would be a file and a folder at once, for two paths`)
    }
  }

  const exported: string[] = []
  // A Map iterates over the entries added while it does: the links of each page join the queue.
  for (const [pathname, from] of queue) {
    const where = from ? `${pathname} (a link of ${from})` : pathname
    const name = decodeURIComponent(pathname)
    // a file of the client's build (public/): `boiler start` serves it before the app, so does the export
    if (await isFile(path.join(options.client, name))) continue
    const response = await server.prerender(new Request(origin + pathname))
    if (response.headers.has('set-cookie')) problems.push(`${where}: sets a cookie, which a file can't`)
    if (response.status !== 200) {
      const location = response.headers.get('location')
      problems.push(
        location
          ? `${where}: redirects to ${location}, which needs a server`
          : `${where}: answers ${response.status}${from ? ' (a broken link? a path of another server goes in boiler({ reload }))' : ''}`,
      )
      continue
    }
    exported.push(pathname)
    if (!response.headers.get('content-type')?.startsWith('text/html')) {
      if (pathname.endsWith('/')) problems.push(`${where}: not a page, at the address of a folder: give it a file's`)
      else await write(name, new Uint8Array(await response.arrayBuffer()), where)
      continue
    }
    const html = await response.text()
    await write(`${staticPage(name)}.html`, html, where)
    // its payload, unless it is an HTML page of its own (not `c.render`): the browser then loads it for real
    const payload = await server.prerender(new Request(`${origin}${pathname}?__rsc`))
    if (payload.headers.get('content-type')?.startsWith('text/x-component'))
      await write(staticPayload(name), new Uint8Array(await payload.arrayBuffer()), where)
    if (options.crawl !== false)
      for (const link of links(html, pathname, origin)) if (!queue.has(link) && !reloads(link)) queue.set(link, pathname)
  }

  for (const pattern of unexported(routes.patterns, exported))
    problems.push(`GET ${pattern}: no page of it exported — list its paths in boiler({ export: { paths } })`)

  // The app's not-found page, which static hosts serve for a path they don't have.
  const notFound = await server.prerender(new Request(origin + NOT_FOUND))
  if (notFound.status === 404 && notFound.headers.get('content-type')?.startsWith('text/html'))
    await write('404.html', await notFound.text(), 'the not-found page')

  if (problems.length) {
    await rm(options.out, { recursive: true, force: true }) // no half site to deploy by mistake
    throw new Error(`boiler: the static export needs a server for:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  }
  return { pages: exported.length }
}
