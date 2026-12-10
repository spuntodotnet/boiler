// The docs: written in Spunto CMS (the list « Doc Boiler », docs-config.ts), read by `@spunto/boiler/docs` when the
// process starts and every 5 minutes. Without a key to the CMS (development, CI, the tests and the build's static
// export) the site serves the snapshot committed in content/docs.json (`npm run docs:snapshot` writes it): it starts
// anywhere, and its tests never depend on the CMS. `DOCS_SOURCE=snapshot` serves the snapshot even with a key.
import { createDocs, docHref, type DocNode, type DocPage, type DocSnapshot, docDescription, searchDocs, type SourcePage, spuntoCms, staticSource } from '@spunto/boiler/docs'
import snapshot from '../content/docs.json'
import { CMS_COLLECTION, CMS_URL, CMS_WORKSPACE } from './docs-config'

const apiKey = process.env.CMS_API_KEY
const fromCms = !!apiKey && process.env.DOCS_SOURCE !== 'snapshot'

// said once, at the start: a production without its key serves the commit's docs, not the CMS's
if (!fromCms) console.info('[docs] no CMS_API_KEY (or DOCS_SOURCE=snapshot): serving the snapshot content/docs.json')

export const docs = createDocs({
  source: fromCms
    ? spuntoCms({ workspace: CMS_WORKSPACE, collection: CMS_COLLECTION, apiKey, url: CMS_URL })
    : staticSource(
        snapshot.pages as SourcePage[],
        Object.fromEntries(Object.entries(snapshot.files as Record<string, { type: string; base64: string }>).map(([id, f]) => [id, { type: f.type, body: Buffer.from(f.base64, 'base64') }])),
      ),
})

export const DOCS_BASE = '/docs'

/** Where a page is served: `/docs` for the introduction, `/docs/<slug>` otherwise. */
export const hrefOf = (page: { slug: string }) => docHref(DOCS_BASE, page)

/** The pages, in the order of the tree. */
export const pagesOf = (s: DocSnapshot) => [...s.pages.values()]

/** The page a path of the site is, if it is one: `/docs`, `/docs/examples/store`. */
export function pageAt(s: DocSnapshot | null, path: string): DocPage | undefined {
  if (!s) return undefined
  if (path === DOCS_BASE) return s.pages.get('')
  return path.startsWith(`${DOCS_BASE}/`) ? s.pages.get(path.slice(DOCS_BASE.length + 1)) : undefined
}

/** The section of a page: its own, or that of the page of the first level it is under (an example: « Examples »). */
export function sectionOf(s: DocSnapshot, page: DocPage): string | null {
  const holds = (n: DocNode): boolean => n.id === page.id || n.children.some(holds)
  return s.tree.find(holds)?.section ?? null
}

export type SearchHit = { title: string; href: string; section: string; excerpt: string }

/** The module's search, with the section of each page: what the search box and /search show. */
export function search(s: DocSnapshot, query: string, limit = 8): SearchHit[] {
  return searchDocs(s, query, limit).map((h) => ({
    title: h.title,
    href: `${hrefOf(h)}${h.anchor ? `#${h.anchor}` : ''}`,
    section: sectionOf(s, s.pages.get(h.slug)!) ?? '',
    excerpt: h.excerpt,
  }))
}

export const descriptionOf = docDescription
