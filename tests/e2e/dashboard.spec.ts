import { expect, test } from '@playwright/test'

// examples/dashboard: panels streamed as their queries answer, a live tile
// polling the typed API, ranges as links.
const base = 'http://127.0.0.1:4313'

test('the shell comes first, the panels follow in the same response', async ({ request }) => {
  const started = Date.now()
  const response = await request.get(`${base}/?range=7d`)
  const html = await response.text()
  // the slowest query takes 1.4 s: the response ends after it, with every panel
  expect(Date.now() - started).toBeGreaterThan(1300)
  expect(html).toContain('class="skeleton')
  expect(html).toContain('Countries')
  expect(html).toContain('France')
})

test('every panel arrives, and the live tile polls', async ({ page }) => {
  await page.goto(base)
  await expect(page.locator('.bars')).toHaveCount(2)
  await expect(page.locator('.chart svg .hit')).toHaveCount(30)
  await expect(page.locator('.live strong')).toHaveText(/^\d+$/)
})

test('a range is a link: the page changes without a reload', async ({ page }) => {
  await page.goto(base)
  await expect(page.locator('.bars')).toHaveCount(2)
  await page.evaluate(() => ((window as any).__same = true))
  await page.click('.ranges >> text=7d')
  await expect(page).toHaveURL(`${base}/?range=7d`)
  await expect(page.locator('.chart svg .hit')).toHaveCount(7)
  expect(await page.evaluate(() => (window as any).__same)).toBe(true)
})
