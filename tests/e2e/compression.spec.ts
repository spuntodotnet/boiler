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
    ['/a?__rsc', 'br'],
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
