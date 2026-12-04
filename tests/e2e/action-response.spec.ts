import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

for (const js of [true, false]) {
  test(`a cookie set by a server action reaches the browser (${js ? 'JavaScript' : 'a plain form'})`, async ({ page, context }) => {
    await page.goto(`${base}/notes${js ? '' : '?__nojs'}`)
    if (js) await expect(page.locator('#indicator')).toHaveText('idle') // hydrated
    await page.click('#remember')
    await expect.poll(async () => (await context.cookies()).find((c) => c.name === 'remembered')?.value).toBeTruthy()
  })
}

test('redirect() in a server action: from JavaScript, a navigation, without a document load', async ({ page }) => {
  await page.goto(`${base}/notes`)
  await expect(page.locator('#indicator')).toHaveText('idle')
  await page.click('#counter') // client state in the layout
  const documents: string[] = []
  page.on('request', (r) => r.resourceType() === 'document' && documents.push(r.url()))
  await page.click('#leave')
  await expect(page).toHaveURL(`${base}/b`)
  await expect(page.locator('h1')).toHaveText('Page B')
  await expect(page.locator('#counter')).toHaveText('1')
  expect(documents).toEqual([])
  await page.goBack()
  await expect(page.locator('h1')).toHaveText('Notes')
})

test('redirect() in a server action, called from code: the call resolves to undefined', async ({ page }) => {
  await page.goto(`${base}/notes`)
  await expect(page.locator('#indicator')).toHaveText('idle')
  await page.click('#leave-js')
  await expect(page).toHaveURL(`${base}/b`)
  await expect(page.locator('h1')).toHaveText('Page B')
  // the action threw (redirect() never returns): the caller gets no value, whatever the action's type says
  await expect.poll(() => page.evaluate(() => (window as { leaveCall?: { settled: boolean; value?: unknown } }).leaveCall)).toEqual({ settled: true })
})

test('redirect() in a server action: a plain form gets a 303, then the page', async ({ page, request }) => {
  await page.goto(`${base}/notes?__nojs`)
  const before = Number(await page.locator('#left').textContent())
  const form = page.locator('form', { has: page.locator('#leave') })
  const fields = await form.evaluate((f: HTMLFormElement) => [...new FormData(f).entries()].map(([k, v]) => [k, String(v)]))
  const res = await request.post(`${base}/notes`, { multipart: Object.fromEntries(fields), maxRedirects: 0, headers: { origin: base } })
  expect(res.status()).toBe(303)
  expect(res.headers().location).toBe('/b')
  await page.click('#leave') // the browser follows it
  await expect(page).toHaveURL(`${base}/b`)
  await page.goto(`${base}/notes?__nojs`)
  // both ran (the other tests of this file may run alongside)
  expect(Number(await page.locator('#left').textContent())).toBeGreaterThanOrEqual(before + 2)
})
