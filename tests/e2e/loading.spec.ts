import { expect, type Page, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'
const click = (page: Page, text: string) =>
  page.evaluate((t) => [...document.querySelectorAll('a')].find((a) => a.textContent === t)!.click(), text)
const scrollY_ = (page: Page) => page.evaluate(() => scrollY)

test.beforeEach(async ({ page }) => {
  await page.goto(`${base}/sk/home`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
})

test('a click shows the skeleton at once, from the top, then the page', async ({ page }) => {
  await page.click('#counter')
  await page.evaluate(() => scrollTo(0, 2000))
  await click(page, 'Slower')
  await expect(page.locator('#skeleton')).toHaveText('any page', { timeout: 400 }) // the server takes 1.2 s
  await expect(page.locator('h1')).toBeHidden()
  expect(await scrollY_(page)).toBe(0)
  await expect(page.locator('#counter')).toHaveText('1') // the layout around stays
  await expect(page.locator('h1')).toHaveText('slow')
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('#skeleton')).toHaveCount(0)
})

test('an address may have its own skeleton', async ({ page }) => {
  await click(page, 'List')
  await expect(page.locator('#skeleton')).toHaveText('a list', { timeout: 400 })
  await expect(page.locator('h1')).toHaveText('list/1')
})

test('the page and its skeleton are never both on screen, nor neither', async ({ page }) => {
  await page.evaluate(() => {
    const seen = ((globalThis as any).seen = new Set<string>())
    const look = () => {
      const h1 = document.querySelector('h1')
      seen.add(`${Boolean(h1?.offsetParent)} ${Boolean(document.querySelector('#skeleton'))}`)
      requestAnimationFrame(look)
    }
    look()
  })
  await click(page, 'Slower')
  await expect(page.locator('h1')).toHaveText('slow')
  await page.waitForTimeout(100)
  expect(await page.evaluate(() => [...(globalThis as any).seen].sort())).toEqual(['false true', 'true false'])
})

test('a page that answers at once shows no skeleton', async ({ page }) => {
  await page.route('**/sk/quick?__rsc=', async (route) => route.fulfill({ response: await route.fetch() }))
  await page.evaluate(() => {
    new MutationObserver(() => document.querySelector('#skeleton') && ((globalThis as any).flashed = true)).observe(document.body, { childList: true, subtree: true })
  })
  await click(page, 'Quick')
  await expect(page.locator('h1')).toHaveText('quick')
  expect(await page.evaluate(() => (globalThis as any).flashed)).toBeUndefined()
})

test('a change of query keeps the page on screen', async ({ page }) => {
  await click(page, 'Sort')
  await page.waitForTimeout(500)
  await expect(page.locator('html')).toHaveAttribute('data-navigating', '')
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('#skeleton')).toHaveCount(0)
})

test('back shows the skeleton, then the page where it was left', async ({ page }) => {
  await page.goto(`${base}/sk/home?ms=900`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.evaluate(() => scrollTo(0, 1800))
  await click(page, 'Quick')
  await expect(page.locator('h1')).toHaveText('quick')
  await page.goBack()
  await expect(page.locator('#skeleton')).toBeVisible({ timeout: 400 })
  await expect(page.locator('h1')).toHaveText('home')
  await expect.poll(() => scrollY_(page)).toBe(1800)
})

test('going back to the page still behind the skeleton shows it again', async ({ page }) => {
  await click(page, 'Slower')
  await expect(page.locator('#skeleton')).toBeVisible({ timeout: 400 })
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('home')
  await expect(page.locator('h1')).toBeVisible()
  await page.waitForTimeout(1500) // past the slow page's answer
  await expect(page.locator('h1')).toHaveText('home')
  await expect(page.locator('#skeleton')).toHaveCount(0)
})
