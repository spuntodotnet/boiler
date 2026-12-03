import { expect, test } from '@playwright/test'

// examples/carnet: what a real app does — a client component calling the typed
// API, a server action with and without JavaScript, navigation.
const base = 'http://127.0.0.1:4311'

test('the like button calls the API', async ({ page }) => {
  await page.goto(`${base}/articles/seo-and-ssr`)
  const like = page.locator('.like')
  const before = Number((await like.textContent())!.replace(/\D/g, ''))
  await like.click()
  await expect(like).toHaveText(`♥ ${before + 1}`)
})

test('the newsletter form validates with Zod, then subscribes', async ({ page }) => {
  await page.goto(base)
  await page.fill('input[name=email]', 'not an email')
  await page.click('.newsletter button')
  await expect(page.locator('.newsletter .error')).toHaveText('Invalid email address')
  await page.fill('input[name=email]', 'e2e@example.com')
  await page.click('.newsletter button')
  await expect(page.locator('.newsletter .ok')).toContainText('Subscribed')
})

test('the newsletter form works without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(base)
  await page.fill('input[name=email]', 'nojs@example.com')
  await page.click('.newsletter button')
  await expect(page.locator('.newsletter .ok')).toContainText('Subscribed')
  await context.close()
})

test('the streamed section arrives, and articles open without a reload', async ({ page }) => {
  await page.goto(base)
  await expect(page.locator('.stats')).toBeVisible()
  await page.click('.articles h3 a >> nth=1')
  await expect(page.locator('article h1')).toHaveText('Hono behind, Server Components in front')
})
