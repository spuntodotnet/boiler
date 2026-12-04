import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

test('a streamed page comes compressed, and still streamed: the shell first, the slow part later', async ({ page }) => {
  const started = Date.now()
  const response = await page.goto(`${base}/streamed`, { waitUntil: 'commit' })
  expect(response!.headers()['content-encoding']).toBe('br') // Chromium takes brotli
  await expect(page.locator('#fallback')).toBeVisible()
  expect(Date.now() - started).toBeLessThan(1500) // before the slow part is ready
  await expect(page.locator('#later')).toHaveText('Later')
})

test('the build files come precompressed, the RSC payload and JSON compressed on the fly', async ({ request }) => {
  const html = await (await request.get(`${base}/a`)).text()
  const script = html.match(/\/assets\/index-[\w-]+\.js/)![0]
  for (const [path, encoding] of [
    [script, 'br'],
    ['/notes?__rsc', 'br'], // 1.7 kB (/a's, under 1 kB, goes as it is)
    ['/long', 'br'],
  ]) {
    const res = await request.get(`${base}${path}`, { headers: { 'accept-encoding': 'br, gzip' } })
    expect(res.headers()['content-encoding'], path).toBe(encoding)
    expect(res.headers()['vary']?.toLowerCase(), path).toContain('accept-encoding')
  }
  const gzip = await request.get(`${base}${script}`, { headers: { 'accept-encoding': 'gzip' } })
  expect(gzip.headers()['content-encoding']).toBe('gzip')
  const identity = await request.get(`${base}${script}`, { headers: { 'accept-encoding': 'identity' } })
  expect(identity.headers()['content-encoding']).toBeUndefined()
  // a few bytes are sent as they are
  const json = await request.get(`${base}/data.json`, { headers: { 'accept-encoding': 'br' } })
  expect(await json.json()).toEqual({ ok: true })
})

test("a few bytes that don't say their length go as they are, with it; more of them are compressed", async () => {
  // fetch, not Playwright's request: it would add its own accept-encoding and decode the body
  const small = await fetch(`${base}/data.json`, { headers: { 'accept-encoding': 'br, gzip' } })
  expect(small.headers.get('content-encoding')).toBeNull()
  expect(small.headers.get('content-length')).toBe('11')
  expect(small.headers.get('vary')).toBeNull()
  expect(await small.text()).toBe('{"ok":true}')
  const big = await fetch(`${base}/big.json`, { headers: { 'accept-encoding': 'br, gzip' } })
  expect(big.headers.get('content-encoding')).toBe('br')
  expect((await big.json()).items).toHaveLength(200)
})
