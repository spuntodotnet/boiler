// Imports the docs written in MDX (site/content/docs, until they moved to Spunto CMS) into the list « Doc Boiler » of
// the CMS, the one the site serves (src/docs.ts): one page per file, the examples under « Examples », in the order of
// their frontmatter, each with its slug, description and section, then published. Replayable: a page is found again
// by its slug and written over, never duplicated — what was written in the CMS since is lost on the pages it imports.
//
//   CMS_API_KEY=… node scripts/docs-import.ts [--rev <commit>] [--only <slug>,…] [--dry-run]
//
// The MDX are read from git at `--rev` (the last commit that had them by default): they are no longer in the tree.
// `--dry-run` prints the blocks instead of writing them. The key must be an editor's (a viewer's only reads).
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import remarkMdx from 'remark-mdx'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import { CMS_COLLECTION_NAME, CMS_URL, CMS_WORKSPACE } from '../src/docs-config.ts'
import { SITE_URL } from '../src/origin.ts'
import { type Bench, type Block, benchBlocks, benchSummaryBlocks, EXAMPLES, type Span } from './bench-blocks.ts'

// the last commit of main with the MDX
const REV = '65534ba'
const REPO = 'spuntodotnet/boiler'
const SECTIONS = ['Getting started', 'Examples', 'Guides', 'Production', 'Internals']
// the CMS's languages are a closed list (text, bash, css, html, json, js, ts, tsx, sql, python, yaml, md)
const LANGUAGES: Record<string, string> = { sh: 'bash', shell: 'bash', dockerfile: 'text' }

type Doc = { file: string; slug: string; title: string; description: string; section: string; order: number; parent?: string; markdown: string }
// mdast, as far as this script reads it
type Node = { type: string; value?: string; depth?: number; ordered?: boolean; checked?: boolean | null; lang?: string | null; url?: string; name?: string; attributes?: { name: string; value: unknown }[]; children?: Node[] }

const args = process.argv.slice(2)
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const dryRun = args.includes('--dry-run')
const rev = flag('--rev') ?? REV
const only = flag('--only')?.split(',')

// ── The MDX, from git ──────────────────────────────────────────────────────────────────────────────────────────

const root = path.resolve(import.meta.dirname, '../..')
const git = (...a: string[]) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })

function readDocs(): Doc[] {
  const files = git('ls-tree', '-r', '--name-only', rev, 'site/content/docs').split('\n').filter((f) => f.endsWith('.mdx'))
  if (!files.length) throw new Error(`no MDX in site/content/docs at ${rev}`)
  const docs = files.map((file) => {
    const source = git('show', `${rev}:${file}`)
    const [, front = '', markdown = ''] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? []
    const meta = Object.fromEntries(front.split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]))
    const name = file.slice('site/content/docs/'.length, -'.mdx'.length)
    return {
      file,
      // the introduction is the docs' own address, /docs
      slug: name === 'index' ? '/' : name,
      title: meta.title!,
      description: meta.description!,
      section: meta.section!,
      order: Number(meta.order),
      parent: name.includes('/') ? name.slice(0, name.lastIndexOf('/')) : undefined,
      markdown,
    }
  })
  return docs.sort((a, b) => a.order - b.order)
}

// ── The examples' components, as blocks ─────────────────────────────────────────────────────────────────────────

const bench: Bench = JSON.parse(git('show', `${rev}:site/content/bench.json`))

// `<Example name file? />`: a bookmark to the example in StackBlitz, which the site draws as its playground
function example(name: string, file = EXAMPLES[name]!.file): Block {
  const url = `https://stackblitz.com/github/${REPO}/tree/main/examples/${name}?file=${encodeURIComponent(file)}`
  return { type: 'bookmark', indent: 0, url, title: `The ${name} example, in StackBlitz` }
}

// ── Markdown → blocks ────────────────────────────────────────────────────────────────────────────────────────────

const parser = unified().use(remarkParse).use(remarkFrontmatter).use(remarkGfm).use(remarkMdx)

/** The blocks of a page; `ids`: slug → the id of its item, for the mentions. */
export function toBlocks(doc: Doc, ids: Map<string, string>): Block[] {
  const here = doc.slug === '/' ? '/docs' : `/docs/${doc.slug}`
  // a link of the site: a mention of the page when it is one (the CMS follows it, and the page's renames), an
  // address at the site otherwise (a section of a page, the API's docs); a mention can't carry an anchor
  const target = (url: string, mentions: boolean): Partial<Span> => {
    if (/^(https?:|mailto:)/.test(url)) return { link: url }
    const absolute = new URL(url, SITE_URL + here)
    const page = absolute.pathname === '/docs' ? '/' : absolute.pathname.replace(/^\/docs\//, '')
    if (mentions && !absolute.hash && absolute.pathname.startsWith('/docs') && ids.has(page)) return { mention: ids.get(page)! }
    return { link: absolute.href }
  }
  const spans = (nodes: Node[] = [], marks: Partial<Span> = {}, mentions = true): Span[] =>
    nodes.flatMap((n): Span[] => {
      switch (n.type) {
        case 'text':
          return [{ text: n.value!, ...marks }]
        case 'inlineCode':
          return [{ text: n.value!, ...marks, code: true }]
        case 'strong':
          return spans(n.children, { ...marks, bold: true }, mentions)
        case 'emphasis':
          return spans(n.children, { ...marks, italic: true }, mentions)
        case 'delete':
          return spans(n.children, { ...marks, strike: true }, mentions)
        case 'link':
          return spans(n.children, { ...marks, ...target(n.url!, mentions) }, mentions)
        case 'break':
          return [{ text: '\n', ...marks }]
        default:
          throw new Error(`${doc.file}: an inline ${n.type}`)
      }
    })
  // consecutive spans with the same marks as one
  const merged = (list: Span[]) =>
    list.reduce<Span[]>((out, s) => {
      const last = out[out.length - 1]
      const { text: _a, ...a } = last ?? { text: '' }
      const { text: _b, ...b } = s
      if (last && JSON.stringify(a) === JSON.stringify(b)) last.text += s.text
      else out.push({ ...s })
      return out
    }, [])

  const blocks = (nodes: Node[], indent: number): Block[] =>
    nodes.flatMap((n): Block[] => {
      switch (n.type) {
        case 'heading':
          return [{ type: 'heading', indent, level: Math.min(Math.max(n.depth!, 1), 3), text: merged(spans(n.children)) }]
        case 'paragraph':
          return [{ type: 'paragraph', indent, text: merged(spans(n.children)) }]
        case 'code':
          return [{ type: 'code', indent, code: n.value!, ...(n.lang && { language: LANGUAGES[n.lang] ?? n.lang }) }]
        case 'thematicBreak':
          return [{ type: 'divider', indent }]
        case 'blockquote':
          return n.children!.flatMap((c) => (c.type === 'paragraph' ? [{ type: 'quote', indent, text: merged(spans(c.children)) }] : blocks([c], indent + 1)))
        case 'list':
          return n.children!.flatMap((item) => {
            const [first, ...rest] = item.children ?? []
            const type = typeof item.checked === 'boolean' ? 'todo' : n.ordered ? 'numbered' : 'bulleted'
            const own = first?.type === 'paragraph' ? merged(spans(first.children)) : []
            return [
              { type, indent, text: own, ...(type === 'todo' && { checked: !!item.checked }) },
              ...blocks(first?.type === 'paragraph' ? rest : (item.children ?? []), indent + 1),
            ]
          })
        case 'table': {
          // a cell holds no mention: the pages it names are addresses
          const rows = n.children!.map((row) => row.children!.map((c) => merged(spans(c.children, {}, false))))
          return [{ type: 'table', indent, headerRow: true, rows }]
        }
        case 'mdxJsxFlowElement': {
          const attr = (name: string) => n.attributes?.find((a) => a.name === name)?.value as string | undefined
          if (n.name === 'Example') return [example(attr('name')!, attr('file'))]
          if (n.name === 'Bench') return benchBlocks(bench, attr('name')!)
          if (n.name === 'BenchSummary') return benchSummaryBlocks(bench)
          throw new Error(`${doc.file}: <${n.name}>`)
        }
        default:
          throw new Error(`${doc.file}: a ${n.type}`)
      }
    })

  const tree = parser.parse(doc.markdown) as Node
  return blocks(tree.children!, 0)
}

// ── The CMS ──────────────────────────────────────────────────────────────────────────────────────────────────────

const key = process.env.CMS_API_KEY
async function cms<T>(method: string, route: string, body?: unknown): Promise<T> {
  const res = await fetch(`${CMS_URL}/workspaces/${CMS_WORKSPACE}${route}`, {
    method,
    headers: { authorization: `Bearer ${key}`, ...(body !== undefined && { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${await res.text()}`)
  return (res.status === 204 ? undefined : res.json()) as Promise<T>
}

type Field = { id: string; key: string; type: string; config?: { options?: string[] } }
type Row = { id: string; title: string; hasChildren: boolean }

/** The list, created with its properties (`slug`, `description`, `section`) when it isn't there. */
async function collection(): Promise<string> {
  const fields = await cms<Field[]>('GET', '/fields')
  const field = async (key: string, name: string, type: string, config?: object) =>
    fields.find((f) => f.key === key) ?? (await cms<Field>('POST', '/fields', { key, name, type, config }))
  const slug = await field('slug', 'Slug', 'text')
  const description = await field('description', 'Description', 'text')
  const section = await field('section', 'Section', 'select', { options: SECTIONS })
  // a section of the docs not yet an option: added
  for (const option of SECTIONS.filter((s) => !section.config?.options?.includes(s))) await cms('POST', `/fields/${section.id}/options`, { value: option })
  const lists = await cms<{ id: string; name: string }[]>('GET', '/collections')
  const found = lists.find((c) => c.name === CMS_COLLECTION_NAME)
  if (found) return found.id
  const created = await cms<{ id: string }>('POST', '/collections', {
    name: CMS_COLLECTION_NAME,
    keyPrefix: 'BDOC',
    presentation: 'pages',
    icon: '📘',
    fieldIds: [slug.id, description.id, section.id],
  })
  console.log(`created the list ${CMS_COLLECTION_NAME}: ${created.id}`)
  return created.id
}

/** The items of the list (drafts too), by slug. */
async function existing(list: string): Promise<Map<string, string>> {
  const bySlug = new Map<string, string>()
  const level = async (parentId?: string) => {
    let cursor: string | null = null
    do {
      const q: URLSearchParams = new URLSearchParams({ limit: '200', ...(parentId && { parentId }), ...(cursor && { cursor }) })
      const r: { rows: Row[]; nextCursor: string | null } = await cms('GET', `/collections/${list}/pages?${q}`)
      for (const row of r.rows) {
        const item = await cms<{ properties: Record<string, unknown> }>('GET', `/items/${row.id}`)
        if (typeof item.properties.slug === 'string') bySlug.set(item.properties.slug, row.id)
        if (row.hasChildren) await level(row.id)
      }
      cursor = r.nextCursor
    } while (cursor)
  }
  await level()
  return bySlug
}

const docs = readDocs()
if (dryRun) {
  const ids = new Map(docs.map((d) => [d.slug, `<${d.slug}>`]))
  for (const doc of docs.filter((d) => !only || only.includes(d.slug))) console.log(doc.slug, JSON.stringify(toBlocks(doc, ids), null, 1))
  process.exit(0)
}
if (!key) throw new Error('CMS_API_KEY: an editor\'s key of the workspace')

const list = await collection()
const ids = await existing(list)
// the pages first, in order, so that the bodies can mention any of them
let previous: Record<string, string | null> = {}
for (const doc of docs) {
  const parentId = doc.parent ? ids.get(doc.parent)! : null
  const properties = { slug: doc.slug, description: doc.description, ...(!doc.parent && { section: doc.section }) }
  const after = previous[parentId ?? ''] ?? null
  let id = ids.get(doc.slug)
  if (!id) {
    id = (await cms<{ id: string }>('POST', `/collections/${list}/items`, { title: doc.title, parentId, afterItemId: after, properties })).id
    ids.set(doc.slug, id)
    console.log(`created ${doc.slug}`)
  } else {
    await cms('PATCH', `/items/${id}`, { title: doc.title, properties })
    await cms('POST', `/items/${id}/move`, { parentId, afterItemId: after, ...(parentId === null && { toRoot: true }) })
  }
  previous = { ...previous, [parentId ?? '']: id }
}
for (const doc of docs.filter((d) => !only || only.includes(d.slug))) {
  const id = ids.get(doc.slug)!
  await cms('PATCH', `/items/${id}`, { blocks: { blocks: toBlocks(doc, ids) } })
  await cms('PUT', `/items/${id}/publication`)
  console.log(`${doc.slug}: written, published`)
}
console.log(`${CMS_URL.replace(/\/api$/, '')}/w/${CMS_WORKSPACE}/c/${list}`)
