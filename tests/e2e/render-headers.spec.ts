import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

test('what a route sets on the context before c.render goes with the page: its HTML and its RSC payload', async ({ request }) => {
  for (const path of ['/visited', '/visited?__rsc']) {
    const res = await request.get(`${base}${path}`)
    expect(res.status(), path).toBe(200)
    expect(res.headers()['set-cookie'], path).toContain('visited=yes')
    expect(res.headers()['x-route'], path).toBe('visited')
  }
})

test('a cookie set by a route reaches the browser on a client-side navigation too', async ({ page }) => {
  await page.goto(`${base}/a`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.evaluate(() => ((window as unknown as { kept: boolean }).kept = true))
  await page.evaluate(() => history.pushState(null, '', '/visited'))
  await expect(page.locator('h1')).toHaveText('Page Visited')
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true) // no document load
  expect((await page.context().cookies()).some((c) => c.name === 'visited' && c.value === 'yes')).toBe(true)
})
