import { type Browser, expect, test } from '@playwright/test'

// examples/store: a search driven by the URL, a cart in a cookie posted to
// plain Hono routes.
const base = 'http://127.0.0.1:4312'

async function noJs(browser: Browser) {
  const context = await browser.newContext({ javaScriptEnabled: false })
  return { context, page: await context.newPage() }
}

test('the search box filters as you type, without a reload', async ({ page }) => {
  await page.goto(base)
  await expect(page.locator('.product')).toHaveCount(12)
  await page.evaluate(() => ((window as any).__same = true))
  await page.fill('input[name=q]', 'kenya')
  await expect(page).toHaveURL(`${base}/?q=kenya`)
  await expect(page.locator('.product')).toHaveCount(1)
  await page.selectOption('select[name=category]', 'brewing')
  await expect(page.locator('[role=status]')).toHaveText('0 products')
  expect(await page.evaluate(() => (window as any).__same)).toBe(true)
})

test('without JavaScript the search is a GET form', async ({ browser }) => {
  const { context, page } = await noJs(browser)
  await page.goto(base)
  await page.fill('input[name=q]', 'grinder')
  await page.click('.search button')
  await expect(page.locator('.product')).toHaveCount(1)
  await context.close()
})

test('the cart, without JavaScript: add, update, order', async ({ browser }) => {
  const { context, page } = await noJs(browser)
  await page.goto(`${base}/products/v60`)
  await page.click('text=Add to cart')
  await page.click('text=Add to cart')
  await expect(page.locator('.badge')).toHaveText('2')
  await page.click('.cart-link')
  await page.fill('input[name=quantity]', '3')
  await page.click('text=Update')
  await expect(page.locator('tfoot .price')).toHaveText('€72.00')
  await page.click('text=Place the order')
  await expect(page.locator('h1')).toHaveText('Thank you')
  await expect(page.locator('.badge')).toHaveText('0')
  await context.close()
})

test('an unknown product is a 404 page', async ({ page }) => {
  const response = await page.goto(`${base}/products/nope`)
  expect(response!.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText('Not found')
})
