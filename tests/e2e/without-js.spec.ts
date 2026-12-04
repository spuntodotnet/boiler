import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

test('a page rendered with js: false is plain HTML: no script, no payload, no module preloaded', async ({ request }) => {
  const html = await (await request.get(`${base}/plain`)).text()
  expect(html).toContain('<h1>Page Plain</h1>')
  expect(html).not.toContain('<script')
  expect(html).not.toContain('modulepreload')
  // the layout's client components are drawn all the same (inert)
  expect(html).toContain('id="counter"')
  // its payload is still there for a navigation from a page with JavaScript
  const rsc = await request.get(`${base}/plain?__rsc`)
  expect(rsc.headers()['content-type']).toMatch(/^text\/x-component/)
})

test('a page with JavaScript navigates to it client-side; its own links load for real', async ({ page }) => {
  await page.goto(`${base}/a`)
  await expect(page.locator('#indicator')).toHaveText('idle') // hydrated
  const documents: string[] = []
  page.on('request', (r) => r.resourceType() === 'document' && documents.push(new URL(r.url()).pathname))
  await page.click('nav >> text=Plain')
  await expect(page.locator('h1')).toHaveText('Page Plain')
  expect(documents).toEqual([]) // rendered from its payload

  await page.goto(`${base}/plain`) // loaded as a document: no JavaScript
  documents.length = 0
  await page.click('#plain-to-b')
  await expect(page.locator('h1')).toHaveText('Page B')
  expect(documents).toEqual(['/b'])
})
