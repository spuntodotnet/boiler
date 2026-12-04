// @spunto/boiler/docs: documentation written in a CMS (Spunto CMS), served by the app as its own pages.
//
// The pages are read when the process starts and again every few minutes, by a loop of the process; a visit only
// reads what the last read kept in memory, never the CMS. A read that fails keeps the previous pages: the CMS
// being down never empties the docs.
import { Hono } from 'hono'
import { Fragment, type ReactNode } from 'react'

/** A piece of a block's text, with its marks (the CMS's format). `mention`: the id of another page. */
export type DocSpan = { text: string; bold?: true; italic?: true; code?: true; strike?: true; link?: string; mention?: string }

/** A block of a page's body (the CMS's format); a type this module doesn't know is shown as its text. */
export type DocBlock = {
  id: string
  type: string
  /** nesting: a block under the previous one with a smaller indent (a list's sub-items, a toggle's content) */
  indent: number
  text?: DocSpan[]
  level?: number
  checked?: boolean
  code?: string
  language?: string
  fileId?: string
  alt?: string
  rows?: DocSpan[][][]
  headerRow?: boolean
  url?: string
  title?: string
}

/** A page as a source gives it: its sub-pages under it, in order. */
export type SourcePage = { id: string; title: string; icon?: string | null; updatedAt?: string; blocks: DocBlock[]; children?: SourcePage[] }

/** Where the pages come from: `spuntoCms()`, `staticSource()`, or yours. */
export type DocsSource = {
  /** the same for the same content: a process keeps one loop per key (Vite's dev server re-runs the app's module) */
  key: string
  /** the published pages, as a tree */
  pages(): Promise<SourcePage[]>
  /** an image of a page (`fileId` of an image block); null if it is gone */
  file(id: string): Promise<{ type: string; body: ArrayBuffer } | null>
}

export type DocPage = { id: string; slug: string; title: string; icon: string | null; updatedAt: string | null; blocks: DocBlock[] }
export type DocNode = { id: string; slug: string; title: string; icon: string | null; children: DocNode[] }

/** What a read of the source kept: what every visit reads. */
export type DocSnapshot = {
  loadedAt: Date
  tree: DocNode[]
  /** by slug, in the order of the tree */
  pages: Map<string, DocPage>
  /** page id → slug: a mention becomes a link */
  slugs: Map<string, string>
  files: Map<string, { type: string; body: Uint8Array }>
}

export type Docs = {
  /** the pages; on a fresh process, waits for the first read (`wait` at most), then null until it succeeds */
  current(): Promise<DocSnapshot | null>
  /** the page a slug named before its page was renamed, for a redirect */
  renamed(slug: string): string | null
  /** reads the source now (the loop goes on) */
  refresh(): Promise<void>
  /** ends the loop */
  stop(): void
}

export type DocsOptions = {
  source: DocsSource
  /** between two reads, in ms: 5 minutes by default */
  every?: number
  /** how long a visit waits for the first read, in ms: 10 s by default */
  wait?: number
}

/** The slug of a title: lower case, without accents or punctuation. */
export function slugify(text: string): string {
  return (
    text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ||
    'page'
  )
}

const plain = (text?: DocSpan[]) => (text ?? []).map((s) => s.text).join('')
const IMAGE = /^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/

async function read(source: DocsSource): Promise<DocSnapshot> {
  const pages = new Map<string, DocPage>()
  const slugs = new Map<string, string>()
  const walk = (list: SourcePage[]): DocNode[] =>
    list.map((p) => {
      let slug = slugify(p.title)
      for (let k = 2; pages.has(slug); k++) slug = `${slugify(p.title)}-${k}`
      const icon = p.icon ?? null
      pages.set(slug, { id: p.id, slug, title: p.title, icon, updatedAt: p.updatedAt ?? null, blocks: p.blocks })
      slugs.set(p.id, slug)
      return { id: p.id, slug, title: p.title, icon, children: walk(p.children ?? []) }
    })
  const tree = walk(await source.pages())
  const files = new Map<string, { type: string; body: Uint8Array }>()
  const ids = new Set([...pages.values()].flatMap((p) => p.blocks.flatMap((b) => (b.type === 'image' && b.fileId ? [b.fileId] : []))))
  await Promise.all(
    [...ids].map(async (id) => {
      const file = await source.file(id)
      // an image gone, or a file that isn't one: not served
      if (file && IMAGE.test(file.type)) files.set(id, { type: file.type, body: new Uint8Array(file.body) })
    }),
  )
  return { loadedAt: new Date(), tree, pages, slugs, files }
}

type Loop = { snapshot: DocSnapshot | null; renamed: Map<string, string>; timer?: ReturnType<typeof setTimeout> }
// One loop per source and process: Vite's dev server evaluates the app's module again at each change, and each
// evaluation would start a loop of its own. The new one takes the pages the previous one had.
const loops: Map<string, Loop> = ((globalThis as any).__spuntoBoilerDocs ??= new Map())

/** The docs of a source, read now and every `every` ms by the process. */
export function createDocs(options: DocsOptions): Docs {
  const every = options.every ?? 5 * 60_000
  const wait = options.wait ?? 10_000
  const previous = loops.get(options.source.key)
  if (previous) clearTimeout(previous.timer)
  const loop: Loop = { snapshot: previous?.snapshot ?? null, renamed: previous?.renamed ?? new Map() }
  loops.set(options.source.key, loop)
  let running: Promise<void> | null = null

  const refresh = () =>
    (running ??= (async () => {
      try {
        const next = await read(options.source)
        // a renamed page: its old slug redirects to it
        for (const [id, slug] of loop.snapshot?.slugs ?? []) {
          const now = next.slugs.get(id)
          if (now && now !== slug) loop.renamed.set(slug, id)
        }
        loop.snapshot = next
      } catch (error) {
        console.error('[boiler/docs] reading the docs failed; the previous pages stay served:', error)
      } finally {
        running = null
      }
    })())

  const schedule = (ms: number) => {
    if (loops.get(options.source.key) !== loop) return // replaced by a newer createDocs()
    loop.timer = setTimeout(async () => {
      await refresh()
      // a process that never got its pages tries again sooner
      schedule(loop.snapshot ? every : Math.min(every, 10_000))
    }, ms)
    // the loop doesn't keep the process alive: `boiler start` stops on SIGTERM
    loop.timer.unref?.()
  }

  const first = loop.snapshot ? Promise.resolve() : refresh()
  first.then(() => schedule(loop.snapshot ? every : Math.min(every, 10_000)))

  return {
    async current() {
      if (!loop.snapshot) await Promise.race([first, new Promise((r) => setTimeout(r, wait).unref?.())])
      return loop.snapshot
    },
    renamed(slug) {
      const id = loop.renamed.get(slug)
      const now = id && loop.snapshot?.slugs.get(id)
      return now && now !== slug ? now : null
    },
    refresh,
    stop() {
      clearTimeout(loop.timer)
      if (loops.get(options.source.key) === loop) loops.delete(options.source.key)
    },
  }
}

export type SpuntoCmsOptions = {
  /** the workspace's id */
  workspace: string
  /** the id of the list whose pages are the docs (a tree: sub-pages are sections) */
  collection: string
  /** a key of the workspace; a viewer's is enough */
  apiKey: string
  /** `https://cms.spunto.net/api` by default */
  url?: string
}

/** The published pages of a list of Spunto CMS: a draft stays in the CMS, a page not published hides its sub-pages. */
export function spuntoCms(options: SpuntoCmsOptions): DocsSource {
  const base = `${(options.url ?? 'https://cms.spunto.net/api').replace(/\/+$/, '')}/workspaces/${options.workspace}`
  const get = (path: string) =>
    fetch(base + path, { headers: { authorization: `Bearer ${options.apiKey}` }, signal: AbortSignal.timeout(20_000) })
  async function json<T>(path: string): Promise<T | null> {
    const res = await get(path)
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Spunto CMS ${path}: ${res.status}`)
    return res.json() as Promise<T>
  }
  type Row = { id: string; hasChildren: boolean }
  type Item = { id: string; title: string; icon: string | null; updatedAt: string; blocks: { blocks: DocBlock[] } }
  async function level(parentId?: string): Promise<SourcePage[]> {
    const out: SourcePage[] = []
    let cursor: string | null = null
    do {
      const query: URLSearchParams = new URLSearchParams({ limit: '200', ...(parentId && { parentId }), ...(cursor && { cursor }) })
      const r: { rows: Row[]; nextCursor: string | null } | null = await json(`/collections/${options.collection}/pages?${query}`)
      if (!r) throw new Error(`Spunto CMS: no list ${options.collection} in workspace ${options.workspace}`)
      const items = await Promise.all(r.rows.map((row) => json<Item>(`/items/${row.id}?version=published`)))
      for (const [i, row] of r.rows.entries()) {
        const item = items[i]
        if (!item) continue // not published
        const children = row.hasChildren ? await level(row.id) : []
        out.push({ id: item.id, title: item.title, icon: item.icon, updatedAt: item.updatedAt, blocks: item.blocks?.blocks ?? [], children })
      }
      cursor = r.nextCursor
    } while (cursor)
    return out
  }
  return {
    key: `spunto-cms:${base}:${options.collection}`,
    pages: () => level(),
    async file(id) {
      const res = await get(`/files/${id}/content`)
      if (!res.ok) return null
      return { type: res.headers.get('content-type')?.split(';')[0] ?? '', body: await res.arrayBuffer() }
    },
  }
}

/** Pages written in code: tests, or docs that don't need a CMS. */
export function staticSource(pages: SourcePage[], files: Record<string, { type: string; body: ArrayBuffer | Uint8Array }> = {}): DocsSource {
  return {
    // the content itself: Vite's dev server re-runs the app's module when you change them
    key: `static:${JSON.stringify(pages)}`,
    pages: async () => pages,
    file: async (id) => {
      const f = files[id]
      return f ? { type: f.type, body: f.body instanceof Uint8Array ? f.body.slice().buffer : f.body } : null
    },
  }
}

// ── Drawing a page ─────────────────────────────────────────────────────────────────────────────────────────

type Ctx = { base: string; files: string; slugs: Map<string, string>; anchors: Map<string, string> }
type Node = { block: DocBlock; children: Node[] }
const SAFE_URL = /^(https?:|mailto:)/i

function nest(blocks: DocBlock[]): Node[] {
  const root: Node[] = []
  const stack: Node[] = []
  for (const block of blocks) {
    const node = { block, children: [] }
    while (stack.length && stack[stack.length - 1]!.block.indent >= block.indent) stack.pop()
    ;(stack.length ? stack[stack.length - 1]!.children : root).push(node)
    stack.push(node)
  }
  return root
}

/** Each heading's anchor, unique in the page. */
function anchors(blocks: DocBlock[]): Map<string, string> {
  const out = new Map<string, string>()
  const used = new Set<string>()
  for (const b of blocks.filter((b) => b.type === 'heading')) {
    let anchor = slugify(plain(b.text))
    for (let k = 2; used.has(anchor); k++) anchor = `${slugify(plain(b.text))}-${k}`
    used.add(anchor)
    out.set(b.id, anchor)
  }
  return out
}

function Spans({ text, ctx }: { text?: DocSpan[]; ctx: Ctx }) {
  return (text ?? []).map((s, i) => {
    let node: ReactNode = s.text
    if (s.code) node = <code>{node}</code>
    if (s.bold) node = <strong>{node}</strong>
    if (s.italic) node = <em>{node}</em>
    if (s.strike) node = <s>{node}</s>
    const mentioned = s.mention && ctx.slugs.get(s.mention)
    if (mentioned) node = <a href={`${ctx.base}/${mentioned}`}>{node}</a>
    else if (s.link && SAFE_URL.test(s.link)) node = <a href={s.link} rel="noreferrer">{node}</a>
    return <Fragment key={i}>{node}</Fragment>
  })
}

function Blocks({ nodes, ctx, all }: { nodes: Node[]; ctx: Ctx; all: DocBlock[] }) {
  // consecutive list items of the same type share one list
  const groups: Node[][] = []
  for (const node of nodes) {
    const last = groups[groups.length - 1]
    const list = ['bulleted', 'numbered', 'todo'].includes(node.block.type)
    if (list && last?.[0]!.block.type === node.block.type) last.push(node)
    else groups.push([node])
  }
  return groups.map((group) => {
    const type = group[0]!.block.type
    const items = group.map((n) => (
      <li key={n.block.id} data-checked={type === 'todo' ? String(!!n.block.checked) : undefined}>
        <Spans text={n.block.text} ctx={ctx} />
        {n.children.length > 0 && <Blocks nodes={n.children} ctx={ctx} all={all} />}
      </li>
    ))
    if (type === 'bulleted') return <ul key={group[0]!.block.id}>{items}</ul>
    if (type === 'numbered') return <ol key={group[0]!.block.id}>{items}</ol>
    if (type === 'todo') return <ul key={group[0]!.block.id} className="todo">{items}</ul>
    return <Block key={group[0]!.block.id} node={group[0]!} ctx={ctx} all={all} />
  })
}

function Block({ node: { block: b, children }, ctx, all }: { node: Node; ctx: Ctx; all: DocBlock[] }) {
  const text = <Spans text={b.text} ctx={ctx} />
  const kids = children.length > 0 && <Blocks nodes={children} ctx={ctx} all={all} />
  switch (b.type) {
    case 'heading': {
      const id = ctx.anchors.get(b.id)
      const content = <a href={`#${id}`}>{text}</a>
      return (
        <>
          {(b.level ?? 1) <= 2 ? <h2 id={id}>{content}</h2> : <h3 id={id}>{content}</h3>}
          {kids}
        </>
      )
    }
    case 'quote':
      return <blockquote>{text}{kids}</blockquote>
    case 'callout':
      return <aside>{text}{kids}</aside>
    case 'code':
      return <pre><code data-language={b.language || undefined}>{b.code ?? plain(b.text)}</code></pre>
    case 'divider':
      return <hr />
    case 'image':
      return b.fileId ? (
        <figure>
          <img src={`${ctx.files}/${b.fileId}`} alt={b.alt ?? ''} loading="lazy" />
          {b.alt && <figcaption>{b.alt}</figcaption>}
          {kids}
        </figure>
      ) : null
    case 'table':
      return (
        <div className="table">
          <table>
            <tbody>
              {(b.rows ?? []).map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (i === 0 && b.headerRow ? <th key={j}><Spans text={cell} ctx={ctx} /></th> : <td key={j}><Spans text={cell} ctx={ctx} /></td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'toggle':
      return <details><summary>{text}</summary>{kids}</details>
    case 'bookmark':
    case 'embed':
      return b.url && SAFE_URL.test(b.url) ? <p><a href={b.url} rel="noreferrer">{b.title || b.url}</a></p> : null
    case 'table_of_contents':
      return (
        <ul>
          {all.filter((h) => h.type === 'heading').map((h) => <li key={h.id}><a href={`#${ctx.anchors.get(h.id)}`}>{plain(h.text)}</a></li>)}
        </ul>
      )
    default:
      return b.text?.length || kids ? <p>{text}{kids}</p> : null
  }
}

/** A page's body, for a page of your own (the docs inside your app's chrome). `base`: where its pages are served. */
export function DocArticle({ docs, page, base, files = `${base}/files` }: { docs: DocSnapshot; page: DocPage; base: string; files?: string }) {
  const ctx: Ctx = { base, files, slugs: docs.slugs, anchors: anchors(page.blocks) }
  return (
    <article className="boiler-docs-article">
      <h1>{page.icon && <span className="icon">{page.icon} </span>}{page.title}</h1>
      <Blocks nodes={nest(page.blocks)} ctx={ctx} all={page.blocks} />
    </article>
  )
}

/** The page's description (`<meta name="description">`): the beginning of its first paragraphs. */
export function docDescription(page: DocPage, max = 160): string {
  const text = page.blocks.filter((b) => b.type === 'paragraph').map((b) => plain(b.text)).join(' ').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text
}

function Tree({ nodes, base, current }: { nodes: DocNode[]; base: string; current?: string }) {
  return (
    <ul>
      {nodes.map((n) => (
        <li key={n.id}>
          <a href={`${base}/${n.slug}`} aria-current={n.slug === current ? 'page' : undefined}>
            {n.icon && <span className="icon">{n.icon} </span>}
            {n.title}
          </a>
          {n.children.length > 0 && <Tree nodes={n.children} base={base} current={current} />}
        </li>
      ))}
    </ul>
  )
}

/** The docs' pages: the tree, the page, its headings. Plain HTML, styled by `--docs-*` variables of your CSS. */
export function DocsView({ docs, page, base }: { docs: DocSnapshot; page: DocPage | null; base: string }) {
  const headings = page?.blocks.filter((b) => b.type === 'heading' && (b.level ?? 1) <= 2) ?? []
  const ids = page ? anchors(page.blocks) : new Map()
  return (
    <div className="boiler-docs">
      <style href="spunto-boiler-docs" precedence="default">{CSS}</style>
      <nav className="boiler-docs-tree" aria-label="Documentation">
        <Tree nodes={docs.tree} base={base} current={page?.slug} />
      </nav>
      {page ? (
        <DocArticle docs={docs} page={page} base={base} />
      ) : (
        <article className="boiler-docs-article">
          <h1>Page not found</h1>
          <p>This page doesn't exist, or no longer does.</p>
        </article>
      )}
      {headings.length > 0 && (
        <nav className="boiler-docs-toc" aria-label="On this page">
          <ul>{headings.map((h) => <li key={h.id}><a href={`#${ids.get(h.id)}`}>{plain(h.text)}</a></li>)}</ul>
        </nav>
      )}
    </div>
  )
}

// Readable as it is, and themable: `--docs-accent`, `--docs-muted`, `--docs-border`, `--docs-code` on the page.
const CSS = `
.boiler-docs{display:grid;grid-template-columns:minmax(12rem,16rem) minmax(0,48rem) minmax(10rem,14rem);gap:2.5rem;line-height:1.65}
@media (max-width:1100px){.boiler-docs{grid-template-columns:minmax(12rem,16rem) minmax(0,1fr)}.boiler-docs-toc{display:none}}
@media (max-width:720px){.boiler-docs{grid-template-columns:minmax(0,1fr)}}
.boiler-docs a{color:var(--docs-accent,#2563eb)}
.boiler-docs-tree ul,.boiler-docs-toc ul{list-style:none;margin:0;padding:0}
.boiler-docs-tree ul ul{padding-left:1rem}
.boiler-docs-tree a,.boiler-docs-toc a{display:block;padding:.2rem 0;color:inherit;text-decoration:none;opacity:.75}
.boiler-docs-tree a[aria-current=page]{opacity:1;font-weight:600;color:var(--docs-accent,#2563eb)}
.boiler-docs-tree a:hover,.boiler-docs-toc a:hover{opacity:1}
.boiler-docs-toc{position:sticky;top:1.5rem;align-self:start;font-size:.875rem}
.boiler-docs-article h2,.boiler-docs-article h3{scroll-margin-top:1.5rem;margin:2.2rem 0 .6rem}
.boiler-docs-article :is(h2,h3) a{color:inherit;text-decoration:none}
.boiler-docs-article code{font-size:.875em;background:var(--docs-code,#f3f4f6);border-radius:.25rem;padding:.1em .3em}
.boiler-docs-article pre{background:var(--docs-code,#f3f4f6);border-radius:.6rem;padding:.9rem 1rem;overflow-x:auto}
.boiler-docs-article pre code{background:none;padding:0}
.boiler-docs-article blockquote{border-left:2px solid var(--docs-border,#e5e7eb);margin:1rem 0;padding-left:1rem;color:var(--docs-muted,#6b7280)}
.boiler-docs-article aside{border:1px solid var(--docs-border,#e5e7eb);border-radius:.6rem;padding:.75rem 1rem;margin:1.2rem 0}
.boiler-docs-article figure{margin:1.5rem 0}
.boiler-docs-article img{display:block;max-width:100%;height:auto;border:1px solid var(--docs-border,#e5e7eb);border-radius:.6rem}
.boiler-docs-article figcaption{text-align:center;font-size:.8rem;color:var(--docs-muted,#6b7280);margin-top:.4rem}
.boiler-docs-article .table{overflow-x:auto;border:1px solid var(--docs-border,#e5e7eb);border-radius:.6rem;margin:1.2rem 0}
.boiler-docs-article table{border-collapse:collapse;width:100%;font-size:.9rem}
.boiler-docs-article td,.boiler-docs-article th{text-align:left;vertical-align:top;padding:.45rem .75rem;border-top:1px solid var(--docs-border,#e5e7eb)}
.boiler-docs-article tr:first-child>*{border-top:0}
.boiler-docs-article ul.todo{list-style:none;padding-left:0}
.boiler-docs-article ul.todo li::before{content:'☐ '}
.boiler-docs-article ul.todo li[data-checked=true]::before{content:'☑ '}
.boiler-docs-article details{border:1px solid var(--docs-border,#e5e7eb);border-radius:.5rem;padding:.5rem .75rem;margin:.6rem 0}
.boiler-docs-article summary{cursor:pointer;font-weight:500}
`

export type DocsRoutesOptions = {
  /** after the page's title in `<title>`: your product's name */
  title?: string
}

/**
 * The docs as pages, to mount where they go: `app.route('/docs', docsRoutes(docs))`. A plain Hono; its pages
 * render in your layout (`c.render`). `/` opens the first page, `/:slug` a page (a renamed page's old slug
 * redirects to it), `/files/:id` its images.
 */
export function docsRoutes(docs: Docs, options: DocsRoutesOptions = {}) {
  const app = new Hono()
  const suffix = options.title ? ` · ${options.title}` : ''
  // the path the sub-app is mounted at, from the request: the same routes can be mounted twice
  const baseOf = (path: string, rest: string) => path.slice(0, path.length - rest.length).replace(/\/+$/, '')
  const unavailable = (c: any) => c.text('The documentation is not loaded yet.', 503, { 'retry-after': '10' })

  app.get('/files/:id', async (c) => {
    const file = (await docs.current())?.files.get(c.req.param('id'))
    if (!file) return c.notFound()
    // an attachment's id names its content: it never changes
    return c.body(file.body as Uint8Array<ArrayBuffer>, 200, { 'content-type': file.type, 'cache-control': 'public, max-age=31536000, immutable' })
  })
  app.get('/', async (c) => {
    const snapshot = await docs.current()
    if (!snapshot) return unavailable(c)
    const first = snapshot.pages.keys().next().value
    const base = baseOf(c.req.path, '')
    return first ? c.redirect(`${base}/${first}`) : c.render(<DocsView docs={snapshot} page={null} base={base} />, { title: `Documentation${suffix}`, status: 404 })
  })
  app.get('/:slug', async (c) => {
    const snapshot = await docs.current()
    if (!snapshot) return unavailable(c)
    const slug = c.req.param('slug')
    const base = baseOf(c.req.path, `/${slug}`)
    const page = snapshot.pages.get(slug)
    if (page) return c.render(<DocsView docs={snapshot} page={page} base={base} />, { title: page.title + suffix, description: docDescription(page) })
    const renamed = docs.renamed(slug)
    if (renamed) return c.redirect(`${base}/${renamed}`, 301)
    return c.render(<DocsView docs={snapshot} page={null} base={base} />, { title: `Page not found${suffix}`, status: 404 })
  })
  return app
}
