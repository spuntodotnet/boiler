import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

test.beforeEach(async ({ page }) => {
  await page.goto(`${base}/a`)
  await expect(page.locator('#indicator')).toHaveText('idle') // hydrated
})

test('a link fetches the RSC payload, not the document, and keeps client state', async ({ page }) => {
  await page.click('#counter')
  await page.click('#counter')
  const documents: string[] = []
  page.on('request', (r) => r.resourceType() === 'document' && documents.push(r.url()))
  const rsc = page.waitForRequest((r) => r.url().endsWith('/b?__rsc='))
  await page.click('nav >> text=B')
  await rsc
  await expect(page.locator('h1')).toHaveText('Page B')
  await expect(page).toHaveTitle('B')
  await expect(page.locator('#counter')).toHaveText('2')
  expect(documents).toEqual([])
})

test('useNavigation() and data-navigating while the next page renders', async ({ page }) => {
  await page.click('nav >> text=Slow')
  await expect(page.locator('#indicator')).toHaveText('going to /slow')
  await expect(page.locator('html')).toHaveAttribute('data-navigating', '')
  await expect(page.locator('h1')).toHaveText('Page A') // the current page stays until the next is ready
  await expect(page.locator('h1')).toHaveText('Page Slow')
  await expect(page.locator('#indicator')).toHaveText('idle')
  await expect(page.locator('html')).not.toHaveAttribute('data-navigating')
})

test('a newer navigation wins over a slower, older one', async ({ page }) => {
  await page.click('nav >> text=Slow')
  await expect(page.locator('#indicator')).toHaveText('going to /slow')
  await page.click('nav >> text=B')
  await expect(page.locator('h1')).toHaveText('Page B')
  await page.waitForTimeout(2000) // past the slow page's answer
  await expect(page.locator('h1')).toHaveText('Page B')
  await expect(page).toHaveURL(`${base}/b`)
  await expect(page.locator('#indicator')).toHaveText('idle')
})

test('navigate() goes like a link', async ({ page }) => {
  await page.click('#go-b')
  await expect(page.locator('h1')).toHaveText('Page B')
  await expect(page).toHaveURL(`${base}/b`)
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Page A')
})

test('a link with a #hash shows its target; a new page starts at its top', async ({ page }) => {
  await page.click('nav >> text=Long end')
  await expect(page.locator('h1')).toHaveText('Page Long')
  await expect(page.locator('#end')).toBeInViewport()
  await page.evaluate(() => scrollTo(0, 2000))
  await page.click('nav >> text=B') // the nav sits at the top: scroll back to reach it
  await expect(page.locator('h1')).toHaveText('Page B')
  expect(await page.evaluate(() => scrollY)).toBe(0)
})

// A page long enough to scroll, left from far down: back and forward land where it was, once it is rendered — not
// where the browser put the page still on screen (B is too short to scroll that far).
const leaveLongFromFarDown = async (page: import('@playwright/test').Page) => {
  await page.goto(`${base}/long`)
  await expect(page.locator('#indicator')).toHaveText('idle')
  await page.evaluate(() => scrollTo(0, 2500))
  await page.evaluate(() => document.querySelector<HTMLAnchorElement>('nav a[href="/b"]')!.click())
  await expect(page.locator('h1')).toHaveText('Page B')
  expect(await page.evaluate(() => scrollY)).toBe(0)
}

test('back and forward return to where each page was scrolled', async ({ page }) => {
  await leaveLongFromFarDown(page)
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Page Long')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(2500)
  await page.goForward()
  await expect(page.locator('h1')).toHaveText('Page B')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
})

test('back after a reload, and back through a #hash of the same page, still land where they were', async ({ page }) => {
  await leaveLongFromFarDown(page)
  await page.reload()
  await expect(page.locator('#indicator')).toHaveText('idle')
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Page Long')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(2500)
  await page.evaluate(() => {
    scrollTo(0, 800)
    document.querySelector<HTMLAnchorElement>('nav a[href="/long#end"]')!.click() // the same page, another #hash
  })
  await expect(page.locator('#end')).toBeInViewport()
  await page.goBack()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(800)
})

test('a link to something that is not a page loads it for real', async ({ page }) => {
  await page.click('nav >> text=JSON')
  await expect(page).toHaveURL(`${base}/data.json`)
  await expect(page.locator('body')).toContainText('"ok":true')
})

test('data-reload opts out of client-side navigation', async ({ page }) => {
  const document = page.waitForRequest((r) => r.resourceType() === 'document' && r.url() === `${base}/b`)
  await page.click('nav >> text=B (reload)')
  await document
  await expect(page.locator('h1')).toHaveText('Page B')
  await expect(page.locator('#counter')).toHaveText('0')
})

test('a path of boiler({ reload }) is loaded for real, without an RSC request first', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  const document = page.waitForRequest((r) => r.resourceType() === 'document' && r.url() === `${base}/elsewhere/page`)
  await page.click('nav >> text=Elsewhere')
  await document
  await expect(page.locator('h1')).toHaveText('Elsewhere')
  expect(requests.filter((u) => u.includes('__rsc'))).toEqual([])
})

test('a rendering error answers 500', async ({ page }) => {
  const response = await page.goto(`${base}/boom`)
  expect(response!.status()).toBe(500)
})
