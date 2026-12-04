import { expect, test } from '@playwright/test'

const base = 'http://127.0.0.1:4310'

// One after the other: the first writes notes, the second checks that a refused action didn't.
test.describe.configure({ mode: 'serial' })

test('a server action reads the session its middleware set, with or without JavaScript', async ({ page, context }) => {
  await context.addCookies([{ name: 'user', value: 'ada', url: base }])
  await page.goto(`${base}/notes`)
  await expect(page.locator('#indicator')).toHaveText('idle') // hydrated
  const before = Number((await page.locator('#notes').textContent())!.split(' ')[0])
  await page.click('#write')
  await expect(page.locator('#notes')).toHaveText(`${before + 1} by ada`)

  await page.goto(`${base}/notes?__nojs`) // a plain HTML form
  await page.click('#write')
  await expect(page.locator('#notes')).toHaveText(`${before + 2} by ada`)
})

test("an action posted to a route that doesn't render doesn't run", async ({ page, request }) => {
  await page.goto(`${base}/notes?__nojs`)
  const form = page.locator('form').first()
  const fields = await form.evaluate((f: HTMLFormElement) => [...new FormData(f).entries()].map(([k, v]) => [k, String(v)]))
  const before = await page.locator('#notes').textContent()
  // A visitor (no session) posts the same action to /private: the route redirects.
  const res = await request.post(`${base}/private`, { multipart: Object.fromEntries(fields), maxRedirects: 0 })
  expect(res.status()).toBe(302)
  await page.goto(`${base}/notes?__nojs`)
  await expect(page.locator('#notes')).toHaveText(before!)
})

test('an action from another origin is refused, a failing one answers 500', async ({ page, request }) => {
  await page.goto(`${base}/notes?__nojs`)
  const fields = (i: number) =>
    page.locator('form').nth(i).evaluate((f: HTMLFormElement) => Object.fromEntries([...new FormData(f).entries()].map(([k, v]) => [k, String(v)])))
  const before = await page.locator('#notes').textContent()
  const forged = await request.post(`${base}/notes`, { multipart: await fields(0), headers: { origin: 'https://evil.example' } })
  expect(forged.status()).toBe(403)
  await page.goto(`${base}/notes?__nojs`)
  await expect(page.locator('#notes')).toHaveText(before!)

  const failed = await request.post(`${base}/notes`, { multipart: await fields(1), headers: { origin: base } })
  expect(failed.status()).toBe(500)
})
