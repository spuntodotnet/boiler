#!/usr/bin/env node
// `boiler start`: serves the production build (dist/) with Node.
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const USAGE = `usage: boiler start      serve the build of \`vite build\` (dist/)

  PORT   port to listen on (3000)
  HOST   address to listen on (0.0.0.0)`

const [command] = process.argv.slice(2)
if (command !== 'start') {
  console.error(USAGE)
  process.exit(command === undefined || command === '--help' || command === '-h' ? 0 : 1)
}

// The server build picks React's development or production flavour at run
// time: without this it would take the development one, whose RSC payload the
// browser's production React refuses to read.
process.env.NODE_ENV ??= 'production'
// Stack traces through the build's source maps (`serverSourcemaps`): your
// files and lines, not the bundle's.
process.setSourceMapsEnabled(true)

const dist = path.resolve('dist')
const { default: server } = await import(pathToFileURL(path.join(dist, 'rsc/index.js')).href)
const statics = serveStatic({ root: path.relative(process.cwd(), path.join(dist, 'client')) })

const app = new Hono()
app.on(['GET', 'HEAD'], '*', statics)
app.all('*', (c) => server.fetch(c.req.raw))

const port = Number(process.env.PORT ?? 3000)
const hostname = process.env.HOST ?? '0.0.0.0'
const listener = serve({ fetch: app.fetch, port, hostname }, () => console.log(`http://localhost:${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => listener.close(() => process.exit(0)))
}
