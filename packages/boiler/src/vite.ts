// The Vite plugin: RSC (two module graphs), React, and the framework's entries
// wired to the user's app.
import react from '@vitejs/plugin-react'
import rsc from '@vitejs/plugin-rsc'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { PluginOption } from 'vite'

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
}

const APP_ID = 'virtual:spunto-boiler/app'
const runtime = (file: string) => fileURLToPath(new URL(`./runtime/${file}`, import.meta.url))

export default function boiler(options: BoilerOptions = {}): PluginOption[] {
  const allowedHosts = options.allowedHosts ?? ['.spunto.net']
  let root = process.cwd()
  return [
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
            __BOILER_RELOAD__: JSON.stringify((options.reload ?? []).map((p) => p.replace(/\/+$/, '') || '/')),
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
    },
  ]
}
