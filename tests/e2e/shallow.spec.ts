import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

test('a shallow navigation changes the address, not the page: no request, back and forward neither', async ({ page }) => {
  const rsc: string[] = []
  page.on('request', (r) => { if (new URL(r.url()).searchParams.has('__rsc')) rsc.push(r.url()) })
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/panel`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  const renders = await page.locator('#panel-renders').textContent()
  await page.click('#open')
  await expect(page.locator('#panel')).toHaveText('panel open')
  expect(new URL(page.url()).search).toBe('?panel=open')
  await page.click('#close')
  await expect(page.locator('#panel')).toHaveText('no panel')
  await page.goForward()
  await expect(page.locator('#panel')).toHaveText('panel open')
  await page.goBack()
  await expect(page.locator('#panel')).toHaveText('no panel')
  expect(rsc).toEqual([])
  expect(await page.locator('#panel-renders').textContent()).toBe(renders)
  expect(errors).toEqual([])
})

test('the server renders a shallow address like any other: a reload hydrates without a mismatch', async ({ page }) => {
  // React reports a hydration mismatch as a page error, not on the console
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/panel?panel=open`)
  await expect(page.locator('#panel')).toHaveText('panel open')
  await expect(page.locator('#where')).toHaveText('/panel')
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  expect(errors).toEqual([])
})

test("a link to the server's parameter fetches the page; back to a shallow entry of the other page fetches it", async ({ page }) => {
  await page.goto(`${base}/panel`)
  await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  await page.click('#open')
  await expect(page.locator('#panel')).toHaveText('panel open')
  const rsc: string[] = []
  page.on('request', (r) => { const u = new URL(r.url()); if (u.searchParams.has('__rsc')) rsc.push(u.searchParams.toString()) })
  await page.click('text=Tab 2')
  await expect(page.locator('#tab')).toHaveText('tab 2')
  await expect(page.locator('#panel')).toHaveText('no panel')
  await page.goBack()
  await expect(page.locator('#tab')).toHaveText('tab 1')
  await expect(page.locator('#panel')).toHaveText('panel open')
  expect(rsc).toEqual(['tab=2&__rsc=', 'panel=open&__rsc='])
})
