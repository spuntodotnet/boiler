#!/usr/bin/env node
// `boiler start`: serves the production build (dist/) with Node.
import { serve } from '@hono/node-server'
import type { Server } from 'node:http'
import { loadBuild } from '../server.js'

const USAGE = `usage: boiler start [dir]   serve the build of \`vite build\` (dir: its outDir, dist by default)

  PORT               port to listen on (3000)
  HOST               address to listen on (0.0.0.0)
  SHUTDOWN_TIMEOUT   seconds given to the requests under way on SIGTERM (10)
  COMPRESS           0: leave compression to a proxy in front (on by default)`

const [command, dist] = process.argv.slice(2)
if (command !== 'start') {
  console.error(USAGE)
  process.exit(command === undefined || command === '--help' || command === '-h' ? 0 : 1)
}

const build = await loadBuild({ dist, compress: process.env.COMPRESS !== '0' })

const port = Number(process.env.PORT ?? 3000)
const hostname = process.env.HOST ?? '0.0.0.0'
const timeout = Number(process.env.SHUTDOWN_TIMEOUT ?? 10) * 1000
const listener = serve({ fetch: (request, env) => build.fetch(request, env), port, hostname }, () =>
  console.log(`http://localhost:${port}`),
) as Server

// On SIGTERM (a deploy, a scale-down): no new connections, the requests under way finish, and the process exits
// once they have — or after SHUTDOWN_TIMEOUT, cutting what is left (a stream that never ends, a client that
// hangs). A browser's keep-alive connection, idle between two requests, would hold `close()` until it times out:
// those are closed as they go idle. A second signal exits at once.
let stopping = false
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (stopping) process.exit(1)
    stopping = true
    listener.close(() => process.exit(0))
    const idle = setInterval(() => listener.closeIdleConnections(), 100)
    idle.unref()
    setTimeout(() => {
      console.error(`boiler: requests still under way after ${timeout / 1000} s (SHUTDOWN_TIMEOUT), closed`)
      listener.closeAllConnections()
      process.exit(0)
    }, timeout).unref()
  })
}
