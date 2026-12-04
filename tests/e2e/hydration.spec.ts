import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

test('before hydration, a button can say it is not ready: useHydrated() and <html data-hydrated>', async ({ page }) => {
  // the browser's JavaScript held back: the page as it is before hydration
  let release!: () => void
  const held = new Promise<void>((r) => (release = r))
  await page.route('**/assets/*.js', async (route) => {
    await held
    await route.continue()
  })
  await page.goto(`${base}/streamed`, { waitUntil: 'commit' })
  await expect(page.locator('#hydrated')).toHaveText('loading')
  await expect(page.locator('#hydrated')).toBeDisabled()
  await expect(page.locator('html')).not.toHaveAttribute('data-hydrated')

  release()
  await expect(page.locator('#hydrated')).toHaveText('ready')
  await expect(page.locator('#hydrated')).toBeEnabled()
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.click('#hydrated')
  await expect(page.locator('#hydrated')).toHaveText('clicked')
})

test('without JavaScript, it stays disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(`${base}/streamed`)
  await expect(page.locator('#hydrated')).toBeDisabled()
  await expect(page.locator('html')).not.toHaveAttribute('data-hydrated')
  await context.close()
})

test('a client component mounted after hydration is ready at once', async ({ page }) => {
  await page.goto(`${base}/a`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.click('nav >> text=B') // a client-side navigation, then to /streamed
  await expect(page.locator('h1')).toHaveText('Page B')
  await page.evaluate(() => history.pushState(null, '', '/streamed'))
  await expect(page.locator('#hydrated')).toHaveText('ready')
})
