import { expect, test } from '@playwright/test'

// examples/kanban: server actions from forms (with and without JavaScript)
// and from drag and drop. The board is shared: each test makes its own cards.
const base = 'http://127.0.0.1:4314'
const column = (page: import('@playwright/test').Page, name: string) => page.locator('.column', { has: page.locator(`h2:text-is("${name}")`) }).first()

function columnOf(page: import('@playwright/test').Page, title: string) {
  return page.locator('.column', { has: page.locator('.card p', { hasText: title }) })
}

test('add a card, move it with its arrows, delete it', async ({ page }) => {
  const title = `js ${Date.now()}`
  await page.goto(base)
  const todo = page.locator('.column').nth(0)
  await todo.locator('input[name=title]').fill(title)
  await todo.locator('.add button').click()
  await expect(todo.locator('.card p', { hasText: title })).toBeVisible()
  await expect(todo.locator('input[name=title]')).toHaveValue('')
  await page.click(`[aria-label="Move “${title}” right"]`)
  await expect(columnOf(page, title).locator('h2')).toContainText('Doing')
  await page.click(`[aria-label="Delete “${title}”"]`)
  await expect(page.locator('.card p', { hasText: title })).toHaveCount(0)
})

test('an empty title is refused by the server', async ({ page }) => {
  await page.goto(base)
  await page.locator('.column').nth(0).locator('.add button').click()
  await expect(page.locator('.error')).toHaveText('A card needs a title')
})

test('without JavaScript: add and move', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  const title = `nojs ${Date.now()}`
  await page.goto(base)
  await page.locator('.column').nth(1).locator('input[name=title]').fill(title)
  await page.locator('.column').nth(1).locator('.add button').click()
  await expect(columnOf(page, title).locator('h2')).toContainText('Doing')
  await page.click(`[aria-label="Move “${title}” right"]`)
  await expect(columnOf(page, title).locator('h2')).toContainText('Done')
  await context.close()
})

test('drag a card to another column', async ({ page }) => {
  const title = `drag ${Date.now()}`
  await page.goto(base)
  await page.locator('.column').nth(0).locator('input[name=title]').fill(title)
  await page.locator('.column').nth(0).locator('.add button').click()
  await page.locator('.card', { hasText: title }).dragTo(column(page, 'Done').locator('h2'))
  await expect(columnOf(page, title).locator('h2')).toContainText('Done')
})
