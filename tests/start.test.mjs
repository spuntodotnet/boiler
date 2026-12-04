// `boiler start` stops on SIGTERM without waiting for ever: the requests under way finish, idle keep-alive
// connections are closed, and SHUTDOWN_TIMEOUT cuts what is left.
// Run after `npm run build`: node --test tests/start.test.mjs
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import http from 'node:http'
import { test } from 'node:test'

const fixture = new URL('./e2e/fixture/', import.meta.url)
const bin = new URL('../packages/boiler/dist/bin/boiler.js', import.meta.url).pathname
let nextPort = 4330

async function start(env = {}) {
  const port = nextPort++
  const server = spawn(process.execPath, [bin, 'start', 'build'], {
    cwd: fixture,
    env: { ...process.env, PORT: String(port), ...env },
  })
  let output = ''
  server.stdout.on('data', (d) => (output += d))
  server.stderr.on('data', (d) => (output += d))
  for (let i = 0; i < 50 && !output.includes('http://'); i++) await new Promise((r) => setTimeout(r, 100))
  const exited = once(server, 'exit')
  // a browser's connection: kept open between requests
  const agent = new http.Agent({ keepAlive: true })
  const get = (path) =>
    new Promise((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path, agent }, (res) => {
          let body = ''
          res.on('data', (d) => (body += d)).on('end', () => resolve({ status: res.statusCode, body }))
          res.on('error', reject)
        })
        .on('error', reject)
    })
  const stop = async () => {
    const at = Date.now()
    server.kill('SIGTERM')
    const [code] = await exited
    return { code, ms: Date.now() - at }
  }
  return { get, stop, output: () => output }
}

test('an idle keep-alive connection does not hold the stop', async () => {
  const server = await start()
  assert.equal((await server.get('/a')).status, 200)
  const { code, ms } = await server.stop()
  assert.equal(code, 0)
  assert.ok(ms < 1000, `stopped in ${ms} ms`)
})

test('a request under way finishes, then the process exits at once', async () => {
  const server = await start()
  const slow = server.get('/slow') // 1.5 s
  await new Promise((r) => setTimeout(r, 300))
  const stopped = server.stop()
  const res = await slow
  assert.equal(res.status, 200)
  assert.match(res.body, /Page Slow/)
  const { code, ms } = await stopped
  assert.equal(code, 0)
  assert.ok(ms < 2500, `stopped in ${ms} ms`) // not the keep-alive timeout (5 s) after the answer
})

test('SHUTDOWN_TIMEOUT cuts the requests still under way', async () => {
  const server = await start({ SHUTDOWN_TIMEOUT: '0.5' })
  const slow = server.get('/slow').then(
    () => 'answered',
    () => 'cut',
  )
  await new Promise((r) => setTimeout(r, 100))
  const { ms } = await server.stop()
  assert.ok(ms < 1200, `stopped in ${ms} ms`)
  assert.equal(await slow, 'cut')
  assert.match(server.output(), /SHUTDOWN_TIMEOUT/)
})
