// A production server's stack traces name the source file and line (server
// source maps, applied by `boiler start`), and each error is logged once.
// Run after `npm run build`: node --test tests/traces.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'

const fixture = new URL('./e2e/fixture/', import.meta.url)
const bin = new URL('../packages/boiler/dist/bin/boiler.js', import.meta.url).pathname
const port = 4320
let server
let output = ''

// where each error is thrown, read from the sources themselves
const lineOf = (file, text) => {
  const lines = readFileSync(new URL(file, fixture), 'utf8').split('\n')
  const at = `${file}:${lines.findIndex((l) => l.includes(text)) + 1}:`
  return at.replace(/[.]/g, '\\.')
}

before(async () => {
  server = spawn(process.execPath, [bin, 'start', 'build'], { cwd: fixture, env: { ...process.env, PORT: String(port) } })
  server.stdout.on('data', (d) => (output += d))
  server.stderr.on('data', (d) => (output += d))
  for (let i = 0; i < 50 && !output.includes('http://'); i++) await new Promise((r) => setTimeout(r, 100))
})
after(() => server.kill())

async function errorFor(path, message) {
  const start = output.length
  const res = await fetch(`http://127.0.0.1:${port}${path}`)
  await res.text()
  assert.equal(res.status, 500)
  await new Promise((r) => setTimeout(r, 300))
  const logged = output.slice(start)
  assert.equal(logged.split(message).length - 1, 1, `logged once:\n${logged}`)
  return logged
}

test('a server component', async () => {
  const logged = await errorFor('/boom', 'boom: a real rendering error')
  assert.match(logged, new RegExp(`at Boom \\(.*/${lineOf('src/app.tsx', "'boom: a real")}`))
  assert.doesNotMatch(logged, /dist\//)
})

test('a route handler', async () => {
  const logged = await errorFor('/boom-route', 'boom: in a route handler')
  assert.match(logged, new RegExp(`/${lineOf('src/app.tsx', "'boom: in a route")}`))
})

test('a client component, during SSR', async () => {
  const logged = await errorFor('/boom-client', 'boom: in a client component')
  assert.match(logged, new RegExp(`at ClientBoom \\(.*/${lineOf('src/client.tsx', "'boom: in a client")}`))
})
