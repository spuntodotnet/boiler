// Writes the Open Graph images (public/og/*.png, see src/og.tsx): starts the site's dev server, which draws each
// card at /__og/…, and captures it with Playwright's headless Chrome at its exact size.
//   npm run og -w boiler-site        (once: npx playwright install chromium)
import { chromium } from '@playwright/test'
import { mkdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'vite'

const root = path.resolve(import.meta.dirname, '..')
const server = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), server: { port: 0 }, logLevel: 'warn' })
await server.listen()
const base = server.resolvedUrls!.local[0]!.replace(/\/$/, '')
const browser = await chromium.launch()
try {
  const cards: { path: string; file: string }[] = await (await fetch(`${base}/__og`)).json()
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  for (const card of cards) {
    await page.goto(base + card.path, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    const out = path.join(root, 'public', card.file)
    await mkdir(path.dirname(out), { recursive: true })
    await page.locator('#og').screenshot({ path: out, animations: 'disabled' })
    console.log(`${card.file}  ${Math.round((await stat(out)).size / 1024)} kB`)
  }
} finally {
  await browser.close()
  await server.close()
}
