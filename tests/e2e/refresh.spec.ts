import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'
const renders = async (page: import('@playwright/test').Page) => Number(await page.locator('#renders').textContent())

test('refresh() renders the page again on the server, keeping client state', async ({ page }) => {
  await page.goto(`${base}/fresh`)
  await expect(page.locator('#indicator')).toHaveText('idle') // hydrated
  await page.click('#counter')
  await page.click('#counter')
  const before = await renders(page)
  const documents: string[] = []
  page.on('request', (r) => r.resourceType() === 'document' && documents.push(r.url()))
  const rsc = page.waitForRequest((r) => r.url().endsWith('/fresh?__rsc='))
  await page.click('#refresh')
  await rsc
  await expect(page.locator('#refresh')).toHaveText('refreshed 1') // the promise resolved
  expect(await renders(page)).toBeGreaterThan(before)
  await expect(page.locator('#counter')).toHaveText('2')
  await expect(page.locator('#indicator')).toHaveText('idle') // not a navigation
  expect(documents).toEqual([])
})

test('a navigation started during a refresh wins over it', async ({ page }) => {
  await page.goto(`${base}/fresh?slow`)
  await expect(page.locator('#indicator')).toHaveText('idle')
  await page.click('#refresh') // 1.5 s on the server
  await page.click('nav >> text=B')
  await expect(page.locator('h1')).toHaveText('Page B')
  await page.waitForTimeout(2000) // past the refresh's answer
  await expect(page.locator('h1')).toHaveText('Page B')
  await expect(page).toHaveURL(`${base}/b`)
})
