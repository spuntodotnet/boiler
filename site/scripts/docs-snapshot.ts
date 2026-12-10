// Writes the snapshot of the docs (content/docs.json): the published pages of the list « Doc Boiler », as the site
// reads them, and their images. The site serves it when it has no key to the CMS (development, CI, the tests), so it
// starts anywhere and its tests never depend on the CMS; run it after a change in the CMS that a test should see.
//
//   CMS_API_KEY=… npm run docs:snapshot -w boiler-site        (a viewer's key is enough)
import { spuntoCms } from '@spunto/boiler/docs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { CMS_COLLECTION, CMS_URL, CMS_WORKSPACE } from '../src/docs-config.ts'

const apiKey = process.env.CMS_API_KEY
if (!apiKey) throw new Error('CMS_API_KEY: a key of the workspace (a viewer\'s is enough)')
const source = spuntoCms({ workspace: CMS_WORKSPACE, collection: CMS_COLLECTION, apiKey, url: CMS_URL })
const pages = await source.pages()
const ids = new Set<string>()
const walk = (list: typeof pages) => list.forEach((p) => (p.blocks.forEach((b) => b.type === 'image' && b.fileId && ids.add(b.fileId)), walk(p.children ?? [])))
walk(pages)
const files: Record<string, { type: string; base64: string }> = {}
for (const id of ids) {
  const file = await source.file(id)
  if (file) files[id] = { type: file.type, base64: Buffer.from(file.body).toString('base64') }
}
const out = path.resolve(import.meta.dirname, '../content/docs.json')
await writeFile(out, `${JSON.stringify({ pages, files }, null, 1)}\n`)
const count = (list: typeof pages): number => list.reduce((n, p) => n + 1 + count(p.children ?? []), 0)
console.log(`content/docs.json: ${count(pages)} pages, ${ids.size} images`)
