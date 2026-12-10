#!/usr/bin/env node
// The examples' numbers, for the docs (site/content/bench.json, written into
// the examples' pages in Spunto CMS by site/scripts/docs-bench.ts): for each app, its build time; for each page, what the
// browser downloads (HTML, JavaScript, CSS: raw and gzipped), the time to the
// first byte and to the last, and the requests per second one Node process
// serves. Run on the production build (`boiler start`), on this machine.
//
//   node scripts/bench.mjs                      every example, printed
//   node scripts/bench.mjs --write              … and written for the site
//   node scripts/bench.mjs store --no-build     one example, its last build
import { spawn, execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import { gzipSync } from 'node:zlib'

const root = new URL('..', import.meta.url).pathname
const boiler = `${root}packages/boiler/dist/bin/boiler.js`

// The pages measured, a few per example: what a visitor opens first.
const APPS = {
  carnet: [
    ['/', 'Home (one slow section, streamed)'],
    ['/articles/hono-and-rsc', 'An article'],
    ['/api/articles', 'API: the articles (JSON)'],
  ],
  store: [
    ['/', 'Catalogue'],
    ['/?q=coffee&sort=price-asc', 'A search'],
    ['/products/aeropress', 'A product'],
    ['/api/products', 'API: the products (JSON)'],
  ],
  dashboard: [
    ['/?range=30d', 'Dashboard (four streamed panels)'],
    ['/api/totals?range=30d', 'API: the totals (JSON)'],
  ],
  kanban: [
    ['/', 'Board'],
    ['/api/cards', 'API: the cards (JSON)'],
  ],
}

const args = process.argv.slice(2)
const write = args.includes('--write')
const build = !args.includes('--no-build')
const only = args.filter((a) => !a.startsWith('--'))
const apps = only.length ? only : Object.keys(APPS)
const DURATION = Number(process.env.BENCH_SECONDS ?? 5)
const CONCURRENCY = Number(process.env.BENCH_CONCURRENCY ?? 16)

const agent = new http.Agent({ keepAlive: true, maxSockets: CONCURRENCY })

// One GET: when its first byte came, when its last did, its body.
function get(url, options = {}) {
  return new Promise((resolve, reject) => {
    const start = performance.now()
    let first = 0
    const chunks = []
    http
      .get(url, { agent }, (res) => {
        res.on('data', (chunk) => {
          first ||= performance.now()
          if (!options.discard) chunks.push(chunk)
        })
        res.on('end', () => {
          const end = performance.now()
          resolve({ status: res.statusCode, ttfb: (first || end) - start, total: end - start, body: Buffer.concat(chunks) })
        })
      })
      .on('error', reject)
  })
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const percentile = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))]
const round = (n, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits

function sizes(buffers) {
  return {
    files: buffers.length,
    bytes: buffers.reduce((a, b) => a + b.length, 0),
    gzip: buffers.reduce((a, b) => a + gzipSync(b).length, 0),
  }
}

// What a first visit downloads besides the HTML, in two parts: the runtime
// (React DOM and Boiler's browser entry, imported by an inline script on every
// page, cached after the first) and the app's own client components (the
// modules the page preloads, and what they import). Then its stylesheets.
async function assets(base, html) {
  const text = html.toString()
  const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]+)"`))?.[1]
  const runtime = new Set(Array.from(text.matchAll(/<script\b[^>]*>import\("([^"]+)"\)/g), (m) => m[1]))
  const modules = new Set()
  const css = new Set()
  for (const tag of text.match(/<(script|link)\b[^>]*>/g) ?? []) {
    if (tag.startsWith('<script') && attr(tag, 'src')) modules.add(attr(tag, 'src'))
    if (/rel="modulepreload"/.test(tag)) modules.add(attr(tag, 'href'))
    if (/rel="stylesheet"/.test(tag)) css.add(attr(tag, 'href'))
  }
  // static imports between chunks (`from"./x.js"`), followed: they load too
  const bodies = new Map()
  const queue = [...runtime, ...modules]
  while (queue.length) {
    const path = queue.shift()
    if (bodies.has(path)) continue
    const body = (await get(new URL(path, base))).body
    bodies.set(path, body)
    for (const m of body.toString().matchAll(/(?:from|import)\s*"(\.{1,2}\/[^"]+\.js)"/g)) {
      const dep = new URL(m[1], new URL(path, base)).pathname
      if (!bodies.has(dep)) queue.push(dep)
      if (runtime.has(path)) runtime.add(dep)
    }
  }
  const pick = (paths) => [...bodies].filter(([p]) => paths(p)).map(([, b]) => b)
  const fetchAll = async (paths) => Promise.all([...paths].map(async (p) => (await get(new URL(p, base))).body))
  return {
    runtime: sizes(pick((p) => runtime.has(p))),
    components: sizes(pick((p) => !runtime.has(p))),
    css: sizes(await fetchAll(css)),
  }
}

// As many requests as CONCURRENCY clients can make in DURATION seconds.
async function load(url) {
  const latencies = []
  const until = performance.now() + DURATION * 1000
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (performance.now() < until) latencies.push((await get(url, { discard: true })).total)
    }),
  )
  return { rps: round(latencies.length / DURATION, 0), p50: round(median(latencies)), p99: round(percentile(latencies, 0.99)) }
}

async function start(dir, port) {
  const server = spawn('node', [boiler, 'start'], { cwd: dir, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' }, stdio: 'ignore' })
  for (let i = 0; i < 100; i++) {
    try {
      if ((await get(`http://127.0.0.1:${port}/healthz`)).status === 200) return server
    } catch {}
    await new Promise((r) => setTimeout(r, 100))
  }
  server.kill()
  throw new Error(`${dir}: the server didn't start`)
}

const results = {}
let port = 4520
for (const name of apps) {
  const dir = `${root}examples/${name}`
  if (!APPS[name]) throw new Error(`unknown example: ${name}`)
  const app = { pages: [] }
  if (build) {
    const t = performance.now()
    execSync('npx vite build --logLevel error', { cwd: dir, stdio: 'inherit' })
    app.buildSeconds = round((performance.now() - t) / 1000)
  }
  const server = await start(dir, ++port)
  try {
    for (const [path, label] of APPS[name]) {
      const url = `http://127.0.0.1:${port}${path}`
      for (let i = 0; i < 20; i++) await get(url) // warm: the first requests compile and fill caches
      const runs = []
      for (let i = 0; i < 30; i++) runs.push(await get(url))
      const html = runs[0].body
      const isHtml = html.subarray(0, 15).toString().toLowerCase().startsWith('<!doctype')
      const page = {
        path,
        label,
        document: { bytes: html.length, gzip: gzipSync(html).length },
        ...(isHtml ? await assets(url, html) : { runtime: sizes([]), components: sizes([]), css: sizes([]) }),
        ttfb: round(median(runs.map((r) => r.ttfb))),
        total: round(median(runs.map((r) => r.total))),
        ...(await load(url)),
      }
      app.pages.push(page)
      console.log(
        `${name.padEnd(9)} ${path.padEnd(28)} runtime ${String(page.runtime.gzip).padStart(6)} B gz · components ${String(page.components.gzip).padStart(5)} B gz · html ${String(page.document.gzip).padStart(6)} B gz · ` +
          `first byte ${page.ttfb} ms · complete ${page.total} ms · ${page.rps} req/s (p99 ${page.p99} ms)`,
      )
    }
  } finally {
    server.kill()
  }
  results[name] = app
}
agent.destroy()

if (write) {
  const commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim()
  const cpus = os.cpus()
  const out = {
    measuredAt: new Date().toISOString().slice(0, 10),
    commit,
    machine: { cpu: cpus[0]?.model.trim() ?? 'unknown', cores: cpus.length, node: process.version, os: `${os.type()} ${os.arch()}` },
    load: { seconds: DURATION, concurrency: CONCURRENCY },
    apps: results,
  }
  writeFileSync(`${root}site/content/bench.json`, `${JSON.stringify(out, null, 2)}\n`)
  console.log('→ site/content/bench.json')
}
