import { expect, test } from '@playwright/test'

// examples/docs exported by `vite build` (dist/static), served by a plain file server (static-server.mjs): no Boiler,
// no Node app behind it.
const base = 'http://127.0.0.1:4315'

// no error in the browser, hydration from the files included (the 404s of the not-found test aside)
let errors: string[] = []
test.beforeEach(({ page }) => {
  errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && errors.push(m.text()))
})
test.afterEach(() => expect(errors).toEqual([]))

test('each page is complete HTML, without JavaScript too', async ({ browser, request }) => {
  const res = await request.get(`${base}/docs/writing`)
  expect(res.status()).toBe(200)
  const html = await res.text()
  expect(html).toContain('<h1>Writing pages</h1>')
  expect(html).toContain('<title>Writing pages — Docs</title>')
  expect(html).toContain('<td><code>content/writing.mdx</code></td>')
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(`${base}/`)
  await page.click('.cards >> text=Install')
  await expect(page.locator('h1')).toHaveText('Install')
  await context.close()
})

test('links fetch the next page’s payload, a file, and keep client state', async ({ page }) => {
  await page.goto(`${base}/`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.fill('.search input', 'kept')
  const documents: string[] = []
  page.on('request', (r) => r.resourceType() === 'document' && documents.push(r.url()))
  const payload = page.waitForResponse(`${base}/docs/install.rsc.txt`)
  await page.click('.sidebar >> text=Install')
  expect((await payload).status()).toBe(200)
  await expect(page.locator('h1')).toHaveText('Install')
  await expect(page).toHaveTitle('Install — Docs')
  await expect(page.locator('.sidebar a[aria-current=page]')).toHaveText('Install')
  await page.click('text=Writing pages →')
  await expect(page.locator('h1')).toHaveText('Writing pages')
  await expect(page.locator('.search input')).toHaveValue('kept')
  expect(documents).toEqual([])
})

test('back and forward go between the exported pages', async ({ page }) => {
  await page.goto(`${base}/docs/introduction`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.click('.sidebar >> text=Search')
  await expect(page.locator('h1')).toHaveText('Search')
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Introduction')
  await expect(page).toHaveURL(`${base}/docs/introduction`)
  await expect(page.locator('.sidebar a[aria-current=page]')).toHaveText('Introduction')
  await page.goForward()
  await expect(page.locator('h1')).toHaveText('Search')
})

test('the search reads the exported JSON', async ({ page }) => {
  await page.goto(`${base}/`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.fill('.search input', 'payload file')
  await page.click('.search >> text=Introduction')
  await expect(page.locator('h1')).toHaveText('Introduction')
})

test('a path the export has not: the host’s 404.html, the app’s not-found page', async ({ page }) => {
  const res = await page.goto(`${base}/docs/nothing`)
  expect(res!.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText('Page not found')
  // a navigation to it: no payload there, the browser loads the address and gets the same
  await page.goto(`${base}/`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.evaluate(() => history.pushState(null, '', '/docs/nothing'))
  await expect(page.locator('h1')).toHaveText('Page not found')
})

test('the routes that are not pages are files', async ({ request }) => {
  expect(await (await request.get(`${base}/robots.txt`)).text()).toContain('Sitemap: https://docs.example.com/sitemap.xml')
  expect(await (await request.get(`${base}/sitemap.xml`)).text()).toContain('<loc>https://docs.example.com/docs/search</loc>')
  const index = await (await request.get(`${base}/search.json`)).json()
  expect(index.map((e: { href: string }) => e.href)).toContain('/docs/install')
})
