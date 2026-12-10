// The Vite plugin: RSC (two module graphs), React, and the framework's entries
// wired to the user's app.
import react from '@vitejs/plugin-react'
import rsc, { getPluginApi } from '@vitejs/plugin-rsc'
import { randomBytes } from 'node:crypto'
import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import type { PluginOption } from 'vite'
import type { ExportOptions } from './export.js'

export type { ExportOptions }

export type BoilerOptions = {
  /** the module whose default export is the Hono app; `src/app.tsx` by default */
  app?: string
  /** hosts the dev and preview servers accept besides localhost */
  allowedHosts?: string[] | true
  /**
   * Source maps for the server builds (`dist/rsc`, `dist/ssr`), which
   * `boiler start` applies: a production stack trace names your file and line,
   * not the bundle's. On by default; they never reach the browser.
   */
  serverSourcemaps?: boolean
  /**
   * How client components are grouped into the browser's chunks
   * (`@vitejs/plugin-rsc`'s `clientChunks`): a chunk per client component
   * module by default, so that a page loads the client components it uses and
   * no others. Return the same name for modules that should share a chunk.
   */
  clientChunks?: (meta: { id: string; normalizedId: string; serverChunk: string }) => string | undefined
  /**
   * Paths of the same origin that this app doesn't serve — the pages of a
   * server it is mounted in (`/app`, `/login`). A link or `navigate()` to one
   * of them, or to a path under it, loads the page for real instead of asking
   * it for an RSC payload first: `data-reload` for links you don't write.
   */
  reload?: string[]
  /**
   * A static export: `vite build` also writes `dist/static`, the app's pages as files (their HTML and RSC payload)
   * with its other GET routes and the client's files, for any static host. What needs a server (a server action, a
   * route other than GET, a cookie, a dynamic route of which no page is listed or linked to) fails the build.
   */
  export?: boolean | ExportOptions
}

const APP_ID = 'virtual:spunto-boiler/app'
const REQUIRE = /__vite_rsc_((?:server_|client_)?)require__/g
const runtime = (file: string) => fileURLToPath(new URL(`./runtime/${file}`, import.meta.url))

// The two transforms of plugin-rsc that warn SOURCEMAP_BROKEN at every build: they only change line 1 of what they
// touch — the license comment of React's server builds (an AsyncLocalStorage import prepended), the import of the
// assets manifest (its path). Every other line keeps its mapping: a production error still names your file and line
// (tests/traces.test.mjs). Their warnings are dropped; any other plugin's still shows.
const HARMLESS_SOURCEMAP_WARNINGS = ['rsc:inject-async-local-storage', 'rsc:virtual:vite-rsc/assets-manifest']

// The client build's files that `loadBuild()` sends compressed: a `.br` and a `.gz` next to each, at the
// highest levels — once at build time, rather than at every request.
const PRECOMPRESSED = /\.(js|mjs|css|html|svg|json|txt|xml|webmanifest|wasm)$/

async function precompress(dir: string) {
  const files = (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile() && PRECOMPRESSED.test(f.name))
    .map((f) => path.join(f.parentPath, f.name))
  await Promise.all(
    files.map(async (file) => {
      const content = await readFile(file)
      const [br, gz] =
        content.length < 1024 // a packet anyway
          ? []
          : await Promise.all([
              promisify(brotliCompress)(content, {
                params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: content.length },
              }),
              promisify(gzip)(content, { level: 9 }),
            ])
      // an outDir that isn't emptied (outside the project) may hold those of an older build
      for (const [ext, compressed] of [['.br', br], ['.gz', gz]] as const) {
        if (compressed && compressed.length < content.length) await writeFile(file + ext, compressed)
        else await rm(file + ext, { force: true })
      }
    }),
  )
}

export default function boiler(options: BoilerOptions = {}): PluginOption[] {
  const allowedHosts = options.allowedHosts ?? ['.spunto.net']
  const reload = (options.reload ?? []).map((p) => p.replace(/\/+$/, '') || '/')
  let root = process.cwd()
  const scope = randomBytes(4).toString('hex')
  return [
    {
      // Before plugin-rsc, which reads where each build goes in its own `config`.
      name: 'spunto-boiler:out-dir',
      config(user) {
        // plugin-rsc writes to dist/client, dist/rsc and dist/ssr whatever
        // `build.outDir` says: `vite build --outDir out` gives out/client,
        // out/rsc and out/ssr, as `loadBuild({ dist: 'out' })` expects.
        const outDir = user.build?.outDir
        if (!outDir) return
        const environments = Object.fromEntries(
          ['client', 'rsc', 'ssr'].map((name) => [
            name,
            { build: { outDir: user.environments?.[name]?.build?.outDir ?? path.join(outDir, name) } },
          ]),
        )
        return { environments }
      },
    },
    rsc({
      entries: {
        rsc: runtime('entry.rsc.js'),
        ssr: runtime('entry.ssr.js'),
        client: runtime('entry.browser.js'),
      },
      // plugin-rsc groups client components by the server chunk that imports
      // them; an app's routes all live in one server chunk, so every page
      // would load every client component of the app.
      clientChunks: options.clientChunks ?? ((meta) => meta.normalizedId),
    }),
    react(),
    {
      name: 'spunto-boiler',
      config(user) {
        // The framework is source code to Vite: neither pre-bundled, nor left
        // as an external dependency of the server build.
        const resolve = { noExternal: ['@spunto/boiler'] }
        const build = { sourcemap: options.serverSourcemaps ?? true }
        // Where the client build puts its fingerprinted files: the server build
        // tells `loadBuild()`, which serves them with a year-long cache.
        const assets = `/${(user.build?.assetsDir ?? 'assets').replace(/^\/+|\/+$/g, '')}/`
        return {
          define: {
            __BOILER_ASSETS__: JSON.stringify(assets),
            __BOILER_RELOAD__: JSON.stringify(reload),
          },
          server: { allowedHosts },
          preview: { allowedHosts },
          optimizeDeps: { exclude: ['@spunto/boiler'] },
          environments: { rsc: { resolve, build }, ssr: { resolve, build } },
        }
      },
      configResolved(config) {
        root = config.root
      },
      resolveId(id) {
        if (id === APP_ID) return path.resolve(root, options.app ?? 'src/app.tsx')
      },
      onLog(_level, log) {
        if (log.code === 'SOURCEMAP_BROKEN' && HARMLESS_SOURCEMAP_WARNINGS.includes(log.plugin!)) return false
      },
    },
    {
      // plugin-rsc's server builds find a client component (SSR) or a server action (a form posted without
      // JavaScript) through functions on `globalThis`, `__vite_rsc_require__` and the two it dispatches to, set when
      // each build's entries load: a second build in the process (`loadBuild()` twice) would replace the first one's,
      // and the first would look its references up in the second (issue #40). Each build gets names of its own
      // instead, `vite_rsc` swapped for eight characters drawn at build time: the same length, so the source maps
      // stay right.
      name: 'spunto-boiler:scope',
      apply: 'build',
      applyToEnvironment: (environment) => environment.name !== 'client',
      transform: {
        filter: { code: /__vite_rsc_/ },
        handler: (code) => ({ code: code.replace(REQUIRE, `__${scope}_$1require__`), map: null }),
      },
    },
    {
      name: 'spunto-boiler:precompress',
      apply: 'build',
      applyToEnvironment: (environment) => environment.name === 'client',
      async writeBundle() {
        await precompress(this.environment.config.build.outDir)
      },
    },
    {
      name: 'spunto-boiler:export',
      apply: 'build',
      // after plugin-rsc's, which builds the three environments
      buildApp: {
        order: 'post',
        async handler(builder) {
          if (!options.export) return
          const { exportStatic } = await import('./export.js')
          const exportOptions = options.export === true ? {} : options.export
          const client = path.resolve(root, builder.environments.client!.config.build.outDir)
          // the server actions plugin-rsc found in the app (`metaMap` since 0.5.x; the record before)
          const manager = getPluginApi(builder.config)?.manager
          const references = manager?.serverReferences?.metaMap ?? new Map(Object.entries(manager?.serverReferenceMetaMap ?? {}))
          const actions = [...references.values()].map((meta) => path.relative(root, meta.importId))
          const out = path.resolve(root, exportOptions.outDir ?? path.join(path.dirname(client), 'static'))
          const { pages } = await exportStatic({
            ...exportOptions,
            client,
            rsc: path.resolve(root, builder.environments.rsc!.config.build.outDir),
            out,
            reload,
            actions,
          })
          builder.config.logger.info(`static export: ${pages} paths in ${path.relative(root, out)}`)
        },
      },
    },
  ]
}
