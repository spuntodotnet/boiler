// Two builds served by one process (issue #40): the example (examples/carnet/dist) and the e2e fixture
// (tests/e2e/fixture/build), each loaded by `loadBuild()`, answered in turn. Each finds its client components (SSR)
// and its server actions in its own build, not in the one whose entries loaded last (plugin-rsc's loaders on
// `globalThis`, before 0.15).
// Run after `npm run build`: node --test tests/builds.test.mjs
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { before, test } from 'node:test'
import { loadBuild } from '../packages/boiler/dist/server.js'

const dir = (path) => fileURLToPath(new URL(path, import.meta.url))
let carnet
let fixture

before(async () => {
  process.chdir(dir('../examples/carnet')) // where it reads its articles
  fixture = await loadBuild({ dist: dir('../tests/e2e/fixture/build'), compress: false })
  carnet = await loadBuild({ dist: dir('../examples/carnet/dist'), compress: false })
})

// First, before any page has rendered: the fixture's action, posted without JavaScript (React's `decodeAction`),
// while the build loaded last is the example's — whose actions module has the same id (src/actions.ts).
test('an action of the build loaded first', async () => {
  const rsc = await (await fixture.fetch(new Request('http://x/notes?__rsc'))).text()
  const before = Number(rsc.match(/"children":\[(\d+)," by "/)[1])
  const form = new FormData()
  form.append(`$ACTION_ID_${rsc.match(/"(\w+#writeNote)"/)[1]}`, '')
  const res = await fixture.fetch(new Request('http://x/notes', { method: 'POST', body: form, headers: { origin: 'http://x' } }))
  const html = await res.text()
  assert.equal(res.status, 200, html.slice(0, 500))
  assert.match(html, new RegExp(`${before + 1}<!-- --> by <!-- -->\\(nobody\\)`))
})

async function page(build, path) {
  const res = await build.fetch(new Request(`http://x${path}`))
  const html = await res.text()
  assert.equal(res.status, 200, `${path}: ${html.slice(0, 500)}`)
  return html
}

// A form posted without JavaScript: the hidden fields React wrote for its action, plus `fields`.
async function post(build, path, fields = {}) {
  const html = await page(build, path)
  const form = new FormData()
  for (const [, name, value] of html.matchAll(/<input type="hidden" name="(\$ACTION_[^"]*)"(?: value="([^"]*)")?/g))
    form.append(name, (value ?? '').replaceAll('&quot;', '"').replaceAll('&amp;', '&'))
  for (const [name, value] of Object.entries(fields)) form.append(name, value)
  const res = await build.fetch(new Request(`http://x${path}`, { method: 'POST', body: form, headers: { origin: 'http://x' } }))
  const body = await res.text()
  assert.ok(res.status < 400, `POST ${path} → ${res.status}: ${body.slice(0, 500)}`)
  return body
}

test('pages with client components, in turn', async () => {
  for (let i = 0; i < 2; i++) {
    assert.match(await page(fixture, '/a'), /Page A/)
    assert.match(await page(carnet, '/'), /Subscribe/)
    assert.match(await page(fixture, '/heavy'), /<h1/)
    assert.match(await page(carnet, '/articles/hono-and-rsc'), /<h1/)
  }
})

test('server actions, in turn', async () => {
  for (let i = 0; i < 2; i++) {
    await post(fixture, '/notes')
    assert.match(await post(carnet, '/', { email: `reader${i}@example.com` }), /Subscribed/)
  }
})

// Called from JavaScript: the RSC request alone, no SSR (`loadServerAction`, which never went through the globals).
// `fields`: a FormData argument, after the state (`useActionState`), encoded as React's `encodeReply` does.
async function call(build, path, id, fields) {
  const body = new FormData()
  body.append('0', JSON.stringify(fields ? [null, '$K1'] : []))
  for (const [name, value] of Object.entries(fields ?? {})) body.append(`_1_${name}`, value)
  const res = await build.fetch(
    new Request(`http://x${path}?__rsc`, { method: 'POST', body, headers: { origin: 'http://x', 'x-rsc-action': id } }),
  )
  const payload = await res.text()
  assert.equal(res.status, 200, `${id}: ${payload.slice(0, 500)}`)
  return payload
}

test('server actions called by JavaScript, in turn', async () => {
  const writeNote = (await (await fixture.fetch(new Request('http://x/notes?__rsc'))).text()).match(/"(\w+#writeNote)"/)[1]
  const subscribe = (await page(carnet, '/')).match(/\w+#subscribe/)[0] // in its form's hidden fields
  for (let i = 0; i < 2; i++) {
    assert.match(await call(fixture, '/notes', writeNote), /"returnValue":\{"ok":true/)
    assert.match(await call(carnet, '/', subscribe, { email: `caller${i}@example.com` }), /Subscribed/)
  }
})
