#!/usr/bin/env node
// `boiler start`: serves the production build (dist/) with Node.
import { serve } from '@hono/node-server'
import { loadBuild } from '../server.js'

const USAGE = `usage: boiler start      serve the build of \`vite build\` (dist/)

  PORT   port to listen on (3000)
  HOST   address to listen on (0.0.0.0)`

const [command] = process.argv.slice(2)
if (command !== 'start') {
  console.error(USAGE)
  process.exit(command === undefined || command === '--help' || command === '-h' ? 0 : 1)
}

const build = await loadBuild()

const port = Number(process.env.PORT ?? 3000)
const hostname = process.env.HOST ?? '0.0.0.0'
const listener = serve({ fetch: (request, env) => build.fetch(request, env), port, hostname }, () => console.log(`http://localhost:${port}`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => listener.close(() => process.exit(0)))
}
