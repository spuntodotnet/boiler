import { expect, test, type Page } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

/** The JavaScript the browser fetched for the page, as text. */
function scripts(page: Page) {
  const bodies: Promise<string>[] = []
  page.on('response', (r) => {
    if (r.request().resourceType() === 'script') bodies.push(r.text().catch(() => ''))
  })
  return async () => (await Promise.all(bodies)).join('\n')
}

test("a page loads its client components, not another page's", async ({ page }) => {
  const js = scripts(page)
  await page.goto(`${base}/a`)
  await expect(page.locator('#indicator')).toHaveText('idle') // hydrated
  expect(await js()).not.toContain('heavy-client-component-marker')
})

test('the page that uses a client component loads it, on navigation too', async ({ page }) => {
  await page.goto(`${base}/a`)
  await expect(page.locator('#indicator')).toHaveText('idle')
  const js = scripts(page)
  await page.click('#go-b') // any client navigation…
  await expect(page.locator('h1')).toHaveText('Page B')
  await page.evaluate(() => history.pushState(null, '', '/heavy')) // …then to /heavy
  await expect(page.locator('#heavy')).toHaveText('heavy-client-component-marker')
  await page.click('#heavy')
  await expect(page.locator('#heavy')).toHaveText('heavy-client-component-marker open')
  expect(await js()).toContain('heavy-client-component-marker')
})
