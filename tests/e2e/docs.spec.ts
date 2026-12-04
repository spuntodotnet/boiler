import { expect, test } from '@playwright/test'

// @spunto/boiler/docs, mounted at /help in the fixture (src/docs.ts).
const base = 'http://127.0.0.1:4310'

for (const javaScriptEnabled of [true, false]) {
  test.describe(javaScriptEnabled ? 'with JavaScript' : 'without JavaScript', () => {
    test.use({ javaScriptEnabled })

    test('the docs open on their first page, in the layout, and a mention leads to its page', async ({ page }) => {
      await page.goto(`${base}/help`)
      await expect(page).toHaveURL(`${base}/help/getting-started`)
      await expect(page).toHaveTitle('Getting started · Fixture')
      await expect(page.locator('nav >> text=Slow')).toBeVisible() // the app's layout
      await expect(page.locator('article h1')).toHaveText('Getting started')
      await expect(page.locator('nav[aria-label=Documentation] a[aria-current=page]')).toHaveText('Getting started')
      // the image, served from the snapshot
      expect(await page.locator('article img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(1)
      await page.click('article >> text=Billing')
      await expect(page).toHaveURL(`${base}/help/billing`)
      await expect(page.locator('article h1')).toHaveText('Billing')
      await expect(page.locator('article th').first()).toHaveText('Plan')
    })

    test('headings have anchors, a toggle opens without JavaScript', async ({ page }) => {
      await page.goto(`${base}/help/getting-started`)
      await page.click('nav[aria-label="On this page"] >> text=Install')
      await expect(page).toHaveURL(`${base}/help/getting-started#install`)
      await expect(page.locator('text=Hidden until opened.')).toBeHidden()
      await page.click('summary >> text=More')
      await expect(page.locator('text=Hidden until opened.')).toBeVisible()
    })

    test('the search finds a page by a word of its text, and leads to the heading it is under', async ({ page }) => {
      await page.goto(`${base}/help/billing`)
      await page.fill('input[name=q]', 'acme')
      await page.press('input[name=q]', 'Enter')
      await expect(page.locator('.boiler-docs-hits a').first()).toHaveText('Getting started')
      await page.click('.boiler-docs-hits a >> nth=0')
      await expect(page).toHaveURL(`${base}/help/getting-started#install`)
    })

    test('an unknown page is a 404 with the tree', async ({ page }) => {
      const res = await page.goto(`${base}/help/nope`)
      expect(res!.status()).toBe(404)
      await expect(page.locator('article h1')).toHaveText('Page not found')
      await expect(page.locator('nav[aria-label=Documentation] >> text=Billing')).toBeVisible()
    })
  })
}

test('with JavaScript, a page of the docs is a navigation, not a new document', async ({ page }) => {
  await page.goto(`${base}/help/getting-started`)
  await expect(page.locator('#indicator')).toHaveText('idle') // hydrated
  await page.click('#counter')
  const documents: string[] = []
  page.on('request', (r) => r.resourceType() === 'document' && documents.push(r.url()))
  await page.click('nav[aria-label=Documentation] >> text=Billing')
  await expect(page.locator('article h1')).toHaveText('Billing')
  await expect(page.locator('#counter')).toHaveText('1')
  expect(documents).toEqual([])
})

test('the search answers JSON to a search box', async ({ request }) => {
  const res = await request.get(`${base}/help/_search?q=invoices`, { headers: { accept: 'application/json' } })
  expect(await res.json()).toEqual({ hits: [expect.objectContaining({ title: 'Billing', href: '/help/billing' })] })
})
