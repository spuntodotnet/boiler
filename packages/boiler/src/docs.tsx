// @spunto/boiler/docs: documentation written in a CMS (Spunto CMS), served by the app as its own pages.
//
// The pages are read when the process starts and again every few minutes, by a loop of the process; a visit only
// reads what the last read kept in memory, never the CMS. A read that fails keeps the previous pages: the CMS
// being down never empties the docs.
import { type Context, Hono } from 'hono'
import { type ComponentType, Fragment, type ReactNode } from 'react'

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
export type SourcePage = {
  id: string
  title: string
  icon?: string | null
  updatedAt?: string
  blocks: DocBlock[]
  children?: SourcePage[]
  /** its address under the docs, when not its title's: `examples/store` (nested), `/` (the docs' own address) */
  slug?: string | null
  /** its `<meta name="description">` and the line under its title; the beginning of its text otherwise */
  description?: string | null
  /** the group of the tree a page of the first level is listed under (`Guides`): consecutive pages share it */
  section?: string | null
}

/** Where the pages come from: `spuntoCms()`, `staticSource()`, or yours. */
export type DocsSource = {
  /** the same for the same content: a process keeps one loop per key (Vite's dev server re-runs the app's module) */
  key: string
  /** the published pages, as a tree */
  pages(): Promise<SourcePage[]>
  /** an image of a page (`fileId` of an image block); null if it is gone */
  file(id: string): Promise<{ type: string; body: ArrayBuffer } | null>
}

/** `slug`: empty for the page served at the docs' own address */
export type DocPage = {
  id: string
  slug: string
  title: string
  icon: string | null
  updatedAt: string | null
  description: string | null
  section: string | null
  blocks: DocBlock[]
}
export type DocNode = { id: string; slug: string; title: string; icon: string | null; section: string | null; children: DocNode[] }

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

/** A slug given by the source: each part of a path slugified, `/` alone the docs' own address (`''`). */
const slugOfPath = (path: string) => path.split('/').filter((s) => s.trim()).map(slugify).join('/')

/**
 * A heading's anchor, as GitHub and MDX (`rehype-slug`) write it: lower case, punctuation dropped, spaces as `-`.
 * A page moved from Markdown keeps the links to its sections.
 */
export function anchorOf(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, '').replace(/ /g, '-')
}

const plain = (text?: DocSpan[]) => (text ?? []).map((s) => s.text).join('')
const IMAGE = /^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/

async function read(source: DocsSource): Promise<DocSnapshot> {
  const pages = new Map<string, DocPage>()
  const slugs = new Map<string, string>()
  const walk = (list: SourcePage[]): DocNode[] =>
    list.map((p) => {
      const wanted = p.slug?.trim() ? slugOfPath(p.slug) : slugify(p.title)
      let slug = wanted
      for (let k = 2; pages.has(slug); k++) slug = `${wanted || 'page'}-${k}`
      const [icon, section] = [p.icon ?? null, p.section?.trim() || null]
      const description = p.description?.trim() || null
      pages.set(slug, { id: p.id, slug, title: p.title, icon, updatedAt: p.updatedAt ?? null, description, section, blocks: p.blocks })
      slugs.set(p.id, slug)
      return { id: p.id, slug, title: p.title, icon, section, children: walk(p.children ?? []) }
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
      const now = id ? loop.snapshot?.slugs.get(id) : undefined
      // `''`: renamed to the docs' own address
      return now !== undefined && now !== slug ? now : null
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
  /**
   * The properties of the list (their keys) that give a page its address, its description and its section; a
   * page whose property is empty gets the default (its title's slug, the beginning of its text, no section).
   * `slug`, `description` and `section` by default.
   */
  properties?: { slug?: string; description?: string; section?: string }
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
  type Item = { id: string; title: string; icon: string | null; updatedAt: string; properties?: Record<string, unknown>; blocks: { blocks: DocBlock[] } }
  const keys = { slug: 'slug', description: 'description', section: 'section', ...options.properties }
  // a text or a select is a string; anything else isn't one of these
  const text = (item: Item, key: string) => (typeof item.properties?.[key] === 'string' ? (item.properties[key] as string) : null)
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
        out.push({
          id: item.id,
          title: item.title,
          icon: item.icon,
          updatedAt: item.updatedAt,
          slug: text(item, keys.slug),
          description: text(item, keys.description),
          section: text(item, keys.section),
          blocks: item.blocks?.blocks ?? [],
          children,
        })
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
      // a copy of its bytes alone: a Node Buffer's slice() is a view, and its buffer may be the whole pool
      return f ? { type: f.type, body: f.body instanceof Uint8Array ? new Uint8Array(f.body).buffer : f.body } : null
    },
  }
}

// ── What a page of the docs shows ──────────────────────────────────────────────────────────────────────────

export type DocHeading = { id: string; anchor: string; text: string; level: number }

/** Everything a page of the docs can show, whatever draws it: computed here once, for every look. */
export type DocView = {
  docs: DocSnapshot
  /** null: no page by this slug */
  page: DocPage | null
  /** where the pages are served: `${base}/<slug>` */
  base: string
  /** where the images are served: `${files}/<id>` */
  files: string
  /** the page's headings, their anchors unique in the page */
  headings: DocHeading[]
  /** the pages above this one, from the top */
  breadcrumbs: DocNode[]
  /** the pages before and after, in the order of the tree */
  prev: DocNode | null
  next: DocNode | null
  /** `docsRoutes()`'s `title`: your product's name */
  title?: string
  /** where a page of the docs is served: `${base}/<slug>`, or `base` for the page at the docs' own address */
  href(page: { slug: string }): string
}

const flatten = (nodes: DocNode[]): DocNode[] => nodes.flatMap((n) => [n, ...flatten(n.children)])

function headingsOf(blocks: DocBlock[]): DocHeading[] {
  const used = new Set<string>()
  return blocks
    .filter((b) => b.type === 'heading')
    .map((b) => {
      // the second « Plans » is `plans-1`, as on GitHub
      let anchor = anchorOf(plain(b.text))
      for (let k = 1; used.has(anchor); k++) anchor = `${anchorOf(plain(b.text))}-${k}`
      used.add(anchor)
      return { id: b.id, anchor, text: plain(b.text), level: b.level ?? 1 }
    })
}

/** The first level of the tree in its sections: consecutive pages of the same `section` (or of none) together. */
export function docSections(tree: DocNode[]): { title: string | null; nodes: DocNode[] }[] {
  const out: { title: string | null; nodes: DocNode[] }[] = []
  for (const n of tree) {
    const last = out[out.length - 1]
    if (last && last.title === n.section) last.nodes.push(n)
    else out.push({ title: n.section, nodes: [n] })
  }
  return out
}

/** Where a page is served under `base`: the page whose slug is empty at `base` itself. */
export const docHref = (base: string, page: { slug: string }) => (page.slug ? `${base}/${page.slug}` : base || '/')

/** The view of a page (`null`: not found), for a page of your own that draws the docs with `DocBody`. */
export function docView(docs: DocSnapshot, page: DocPage | null, base: string, options: { files?: string; title?: string } = {}): DocView {
  const all = flatten(docs.tree)
  const i = page ? all.findIndex((n) => n.id === page.id) : -1
  const trail = (nodes: DocNode[], path: DocNode[]): DocNode[] | null => {
    for (const n of nodes) {
      if (n.id === page?.id) return path
      const found = trail(n.children, [...path, n])
      if (found) return found
    }
    return null
  }
  return {
    docs,
    page,
    base,
    files: options.files ?? `${base}/files`,
    headings: page ? headingsOf(page.blocks) : [],
    breadcrumbs: (page && trail(docs.tree, [])) ?? [],
    prev: i > 0 ? all[i - 1]! : null,
    next: i >= 0 && i < all.length - 1 ? all[i + 1]! : null,
    title: options.title,
    href: (p) => docHref(base, p),
  }
}

/** The page's description (`<meta name="description">`): the source's, or the beginning of its first paragraphs. */
export function docDescription(page: DocPage, max = 160): string {
  if (page.description) return page.description
  const text = page.blocks.filter((b) => b.type === 'paragraph').map((b) => plain(b.text)).join(' ').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text
}

/** About 140 characters of `text` around `at`, cut between words. */
function around(text: string, at: number): string {
  let start = Math.max(0, at - 60)
  let end = Math.min(text.length, at + 80)
  if (start > 0) start = text.indexOf(' ', start) + 1 || at
  if (end < text.length) end = text.lastIndexOf(' ', end) > at ? text.lastIndexOf(' ', end) : end
  const middle = text.slice(start, end).replace(/\s+/g, ' ').trim()
  return `${start > 0 ? '…' : ''}${middle}${end < text.length ? '…' : ''}`
}

export type DocHit = { slug: string; title: string; icon: string | null; excerpt: string; anchor?: string }

/** A small full-text search: every word must appear; the title first, then the headings, then the text. */
export function searchDocs(docs: DocSnapshot, query: string, limit = 8): DocHit[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const hits = [...docs.pages.values()].flatMap((page) => {
    const text = page.blocks.map((b) => plain(b.text) || b.code || (b.rows ?? []).flat().map(plain).join(' ')).join('\n')
    const [title, body] = [fold(page.title), fold(text)]
    const headings = headingsOf(page.blocks)
    let score = 0
    for (const w of words) {
      if (!title.includes(w) && !body.includes(w)) return []
      score += (title.includes(w) ? 10 : 0) + (headings.some((h) => fold(h.text).includes(w)) ? 4 : 0) + Math.min(body.split(w).length - 1, 5)
    }
    // the excerpt around the first word found in the text, under the heading it is in
    const at = body.indexOf(words[0]!)
    const excerpt = at < 0 ? docDescription(page, 140) : around(text, at)
    const heading = at < 0 ? undefined : headings.filter((h) => text.indexOf(h.text) <= at).pop()
    return [{ score, hit: { slug: page.slug, title: page.title, icon: page.icon, excerpt, anchor: heading?.anchor } }]
  })
  return hits.sort((a, b) => b.score - a.score).slice(0, limit).map((h) => h.hit)
}

// ── Drawing it ───────────────────────────────────────────────────────────────────────────────────────────────

type Children = { children?: ReactNode }

/**
 * What draws the docs. Each has a plain default (`defaultComponents`); give yours to `docsRoutes()` or `DocBody`
 * — all of them, as a design system does, or a few. Server components: they may be `async` (a highlighter in
 * `Code`) and render client components.
 */
export type DocsComponents = {
  /** the whole page: the tree, the page (`body`, null when not found), its headings */
  Page: ComponentType<{ view: DocView; body: ReactNode }>
  Heading: ComponentType<Children & { level: 2 | 3; anchor: string }>
  Paragraph: ComponentType<Children>
  List: ComponentType<Children & { type: 'bulleted' | 'numbered' | 'todo' }>
  ListItem: ComponentType<Children & { checked?: boolean }>
  Code: ComponentType<{ code: string; language?: string }>
  InlineCode: ComponentType<Children>
  Quote: ComponentType<Children>
  Callout: ComponentType<Children>
  Divider: ComponentType<{}>
  Image: ComponentType<{ src: string; alt: string }>
  Table: ComponentType<{ head: ReactNode[] | null; rows: ReactNode[][] }>
  Toggle: ComponentType<Children & { summary: ReactNode }>
  Bookmark: ComponentType<{ href: string; title: string }>
  /** `page`: a mention of another page of the docs; otherwise a link out */
  Link: ComponentType<Children & { href: string; page?: DocNode }>
}

type Node = { block: DocBlock; children: Node[] }
type Ctx = { view: DocView; c: DocsComponents; anchors: Map<string, string>; nodes: Map<string, DocNode> }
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

function Spans({ text, ctx }: { text?: DocSpan[]; ctx: Ctx }) {
  const { c } = ctx
  return (text ?? []).map((s, i) => {
    let node: ReactNode = s.text
    if (s.code) node = <c.InlineCode>{node}</c.InlineCode>
    if (s.bold) node = <strong>{node}</strong>
    if (s.italic) node = <em>{node}</em>
    if (s.strike) node = <s>{node}</s>
    const page = s.mention ? ctx.nodes.get(s.mention) : undefined
    if (page) node = <c.Link href={ctx.view.href(page)} page={page}>{node}</c.Link>
    else if (s.link && SAFE_URL.test(s.link)) node = <c.Link href={s.link}>{node}</c.Link>
    return <Fragment key={i}>{node}</Fragment>
  })
}

const LISTS = ['bulleted', 'numbered', 'todo'] as const
type ListType = (typeof LISTS)[number]

function Blocks({ nodes, ctx }: { nodes: Node[]; ctx: Ctx }) {
  const { c } = ctx
  // consecutive list items of the same type share one list
  const groups: Node[][] = []
  for (const node of nodes) {
    const last = groups[groups.length - 1]
    if (LISTS.includes(node.block.type as ListType) && last?.[0]!.block.type === node.block.type) last.push(node)
    else groups.push([node])
  }
  return groups.map((group) => {
    const type = group[0]!.block.type
    if (!LISTS.includes(type as ListType)) return <Block key={group[0]!.block.id} node={group[0]!} ctx={ctx} />
    return (
      <c.List key={group[0]!.block.id} type={type as ListType}>
        {group.map((n) => (
          <c.ListItem key={n.block.id} checked={type === 'todo' ? !!n.block.checked : undefined}>
            <Spans text={n.block.text} ctx={ctx} />
            {n.children.length > 0 && <Blocks nodes={n.children} ctx={ctx} />}
          </c.ListItem>
        ))}
      </c.List>
    )
  })
}

function Block({ node: { block: b, children }, ctx }: { node: Node; ctx: Ctx }) {
  const { c, view } = ctx
  const text = <Spans text={b.text} ctx={ctx} />
  const kids = children.length > 0 && <Blocks nodes={children} ctx={ctx} />
  switch (b.type) {
    case 'heading':
      return (
        <>
          <c.Heading level={(b.level ?? 1) <= 2 ? 2 : 3} anchor={ctx.anchors.get(b.id)!}>{text}</c.Heading>
          {kids}
        </>
      )
    case 'quote':
      return <c.Quote>{text}{kids}</c.Quote>
    case 'callout':
      return <c.Callout>{text}{kids}</c.Callout>
    case 'code':
      return <c.Code code={b.code ?? plain(b.text)} language={b.language || undefined} />
    case 'divider':
      return <c.Divider />
    case 'image':
      return b.fileId ? <c.Image src={`${view.files}/${b.fileId}`} alt={b.alt ?? ''} /> : null
    case 'table': {
      const rows = (b.rows ?? []).map((row) => row.map((cell, j) => <Spans key={j} text={cell} ctx={ctx} />))
      return b.headerRow ? <c.Table head={rows[0] ?? null} rows={rows.slice(1)} /> : <c.Table head={null} rows={rows} />
    }
    case 'toggle':
      return <c.Toggle summary={text}>{kids}</c.Toggle>
    case 'bookmark':
    case 'embed':
      return b.url && SAFE_URL.test(b.url) ? <c.Bookmark href={b.url} title={b.title || b.url} /> : null
    case 'table_of_contents':
      return (
        <c.List type="bulleted">
          {view.headings.map((h) => (
            <c.ListItem key={h.id}><c.Link href={`#${h.anchor}`}>{h.text}</c.Link></c.ListItem>
          ))}
        </c.List>
      )
    default:
      return b.text?.length || kids ? <c.Paragraph>{text}{kids}</c.Paragraph> : null
  }
}

/** A page's body, its blocks drawn by `components` (the defaults where you give none). */
export function DocBody({ view, components }: { view: DocView; components?: Partial<DocsComponents> }) {
  if (!view.page) return null
  const c = { ...defaultComponents, ...components }
  const ctx: Ctx = {
    view,
    c,
    anchors: new Map(view.headings.map((h) => [h.id, h.anchor])),
    nodes: new Map(flatten(view.docs.tree).map((n) => [n.id, n])),
  }
  return <Blocks nodes={nest(view.page.blocks)} ctx={ctx} />
}

// ── The defaults: plain HTML, readable as it is ───────────────────────────────────────────────────────────────

function Tree({ nodes, view }: { nodes: DocNode[]; view: DocView }) {
  return (
    <ul>
      {nodes.map((n) => (
        <li key={n.id}>
          <a href={view.href(n)} aria-current={n.id === view.page?.id ? 'page' : undefined}>
            {n.icon && <span className="icon">{n.icon} </span>}
            {n.title}
          </a>
          {n.children.length > 0 && <Tree nodes={n.children} view={view} />}
        </li>
      ))}
    </ul>
  )
}

function DefaultPage({ view, body }: { view: DocView; body: ReactNode }) {
  const { page, base, prev, next } = view
  return (
    <div className="boiler-docs">
      <style href="spunto-boiler-docs" precedence="default">{CSS}</style>
      <nav className="boiler-docs-tree" aria-label="Documentation">
        <form action={`${base}/_search`} role="search">
          <input type="search" name="q" placeholder="Search" aria-label="Search the docs" />
        </form>
        {docSections(view.docs.tree).map((s, i) => (
          <Fragment key={i}>
            {s.title && <p className="boiler-docs-section">{s.title}</p>}
            <Tree nodes={s.nodes} view={view} />
          </Fragment>
        ))}
      </nav>
      <article className="boiler-docs-article">
        {page ? (
          <>
            <h1>{page.icon && <span className="icon">{page.icon} </span>}{page.title}</h1>
            {page.description && <p className="boiler-docs-lede">{page.description}</p>}
            {body}
            {(prev || next) && (
              <nav className="boiler-docs-pager" aria-label="Previous and next">
                {prev ? <a href={view.href(prev)} rel="prev">← {prev.title}</a> : <span />}
                {next && <a href={view.href(next)} rel="next">{next.title} →</a>}
              </nav>
            )}
          </>
        ) : (
          <>
            <h1>Page not found</h1>
            <p>This page doesn't exist, or no longer does.</p>
          </>
        )}
      </article>
      {view.headings.some((h) => h.level <= 2) && (
        <nav className="boiler-docs-toc" aria-label="On this page">
          <ul>{view.headings.filter((h) => h.level <= 2).map((h) => <li key={h.id}><a href={`#${h.anchor}`}>{h.text}</a></li>)}</ul>
        </nav>
      )}
    </div>
  )
}

export const defaultComponents: DocsComponents = {
  Page: DefaultPage,
  Heading: ({ level, anchor, children }) => {
    const H = level === 2 ? 'h2' : 'h3'
    return <H id={anchor}><a href={`#${anchor}`}>{children}</a></H>
  },
  Paragraph: ({ children }) => <p>{children}</p>,
  List: ({ type, children }) => (type === 'numbered' ? <ol>{children}</ol> : <ul className={type === 'todo' ? 'todo' : undefined}>{children}</ul>),
  ListItem: ({ checked, children }) => <li data-checked={checked === undefined ? undefined : String(checked)}>{children}</li>,
  Code: ({ code, language }) => <pre><code data-language={language}>{code}</code></pre>,
  InlineCode: ({ children }) => <code>{children}</code>,
  Quote: ({ children }) => <blockquote>{children}</blockquote>,
  Callout: ({ children }) => <aside>{children}</aside>,
  Divider: () => <hr />,
  Image: ({ src, alt }) => (
    <figure>
      <img src={src} alt={alt} loading="lazy" />
      {alt && <figcaption>{alt}</figcaption>}
    </figure>
  ),
  Table: ({ head, rows }) => (
    <div className="table">
      <table>
        {head && <thead><tr>{head.map((cell, i) => <th key={i}>{cell}</th>)}</tr></thead>}
        <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  ),
  Toggle: ({ summary, children }) => <details><summary>{summary}</summary>{children}</details>,
  Bookmark: ({ href, title }) => <p><a href={href} rel="noreferrer">{title}</a></p>,
  Link: ({ href, page, children }) => (page || href.startsWith('#') ? <a href={href}>{children}</a> : <a href={href} rel="noreferrer">{children}</a>),
}

// Readable as it is, and themable: `--docs-accent`, `--docs-muted`, `--docs-border`, `--docs-code` on the page.
const CSS = `
.boiler-docs{display:grid;grid-template-columns:minmax(12rem,16rem) minmax(0,48rem) minmax(10rem,14rem);gap:2.5rem;line-height:1.65}
@media (max-width:1100px){.boiler-docs{grid-template-columns:minmax(12rem,16rem) minmax(0,1fr)}.boiler-docs-toc{display:none}}
@media (max-width:720px){.boiler-docs{grid-template-columns:minmax(0,1fr)}}
.boiler-docs a{color:var(--docs-accent,#2563eb)}
.boiler-docs-tree ul,.boiler-docs-toc ul{list-style:none;margin:0;padding:0}
.boiler-docs-tree ul ul{padding-left:1rem}
.boiler-docs-section{margin:1.2rem 0 .3rem;font-size:.75rem;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--docs-muted,#6b7280)}
.boiler-docs-lede{font-size:1.1rem;color:var(--docs-muted,#6b7280)}
.boiler-docs-tree input{width:100%;box-sizing:border-box;margin-bottom:1rem;padding:.4rem .6rem;border:1px solid var(--docs-border,#e5e7eb);border-radius:.4rem;font:inherit}
.boiler-docs-tree a,.boiler-docs-toc a{display:block;padding:.2rem 0;color:inherit;text-decoration:none;opacity:.75}
.boiler-docs-tree a[aria-current=page]{opacity:1;font-weight:600;color:var(--docs-accent,#2563eb)}
.boiler-docs-tree a:hover,.boiler-docs-toc a:hover{opacity:1}
.boiler-docs-toc{position:sticky;top:1.5rem;align-self:start;font-size:.875rem}
.boiler-docs-pager{display:flex;justify-content:space-between;gap:1rem;margin-top:3rem;padding-top:1.5rem;border-top:1px solid var(--docs-border,#e5e7eb)}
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
.boiler-docs-article thead th{border-top:0}
.boiler-docs-article tbody:first-child tr:first-child td{border-top:0}
.boiler-docs-article ul.todo{list-style:none;padding-left:0}
.boiler-docs-article ul.todo li::before{content:'☐ '}
.boiler-docs-article ul.todo li[data-checked=true]::before{content:'☑ '}
.boiler-docs-article details{border:1px solid var(--docs-border,#e5e7eb);border-radius:.5rem;padding:.5rem .75rem;margin:.6rem 0}
.boiler-docs-article summary{cursor:pointer;font-weight:500}
.boiler-docs-hits{list-style:none;padding:0}
.boiler-docs-hits li{margin:1rem 0}
.boiler-docs-hits p{margin:.2rem 0;color:var(--docs-muted,#6b7280);font-size:.9rem}
`

// ── The routes ───────────────────────────────────────────────────────────────────────────────────────────────

export type DocsRoutesOptions = {
  /** after the page's title in `<title>`: your product's name */
  title?: string
  /** between the page's title and `title`: ` · ` by default */
  separator?: string
  /** what draws the docs: a design system's, or a few of yours over the defaults */
  components?: Partial<DocsComponents>
  /** the words of the pages the routes make themselves, in your docs' language: English by default */
  labels?: Partial<DocsLabels>
  /** a page's `<meta name="description">`: `docDescription(page)` by default */
  description?: (page: DocPage) => string
}

/** The titles (and description) of the pages `docsRoutes()` makes itself, and its answer while the docs load. */
export type DocsLabels = {
  /** a slug without a page (and `/` when there are no pages) */
  notFound: string
  notFoundDescription?: string
  /** the results of `/_search` without JavaScript: `${search}: ${query}` */
  search: string
  /** the title of `/` when there are no pages */
  docs: string
  /** the 503's text, before the first read */
  unavailable: string
}

const LABELS: DocsLabels = { notFound: 'Page not found', search: 'Search', docs: 'Documentation', unavailable: 'The documentation is not loaded yet.' }

/**
 * The docs as pages, to mount where they go: `app.route('/docs', docsRoutes(docs))`. A plain Hono; its pages
 * render in your layout (`c.render`). `/` opens the first page, `/:slug` a page (a renamed page's old slug
 * redirects to it), `/files/:id` its images, `/_search?q=` the search (JSON when asked, a page otherwise).
 */
export function docsRoutes(docs: Docs, options: DocsRoutesOptions = {}) {
  const app = new Hono()
  const c = { ...defaultComponents, ...options.components }
  const suffix = options.title ? `${options.separator ?? ' · '}${options.title}` : ''
  const labels = { ...LABELS, ...options.labels }
  const describe = options.description ?? docDescription
  const notFound = { title: `${labels.notFound}${suffix}`, description: labels.notFoundDescription, status: 404 as const }
  // the path the sub-app is mounted at, from the request: the same routes can be mounted twice
  const baseOf = (path: string, rest: string) => path.slice(0, path.length - rest.length).replace(/\/+$/, '')
  const unavailable = (ctx: Context) => ctx.text(labels.unavailable, 503, { 'retry-after': '10' })
  const view = (snapshot: DocSnapshot, page: DocPage | null, base: string) => docView(snapshot, page, base, { title: options.title })

  const file = async (ctx: Context, id: string) => {
    const f = (await docs.current())?.files.get(id)
    if (!f) return ctx.notFound()
    // an attachment's id names its content: it never changes
    return ctx.body(f.body as Uint8Array<ArrayBuffer>, 200, { 'content-type': f.type, 'cache-control': 'public, max-age=31536000, immutable' })
  }
  app.get('/_search', async (ctx) => {
    const snapshot = await docs.current()
    if (!snapshot) return unavailable(ctx)
    const base = baseOf(ctx.req.path, '/_search')
    const q = ctx.req.query('q') ?? ''
    const hits = searchDocs(snapshot, q, Number(ctx.req.query('limit')) || 8).map((h) => ({ ...h, href: `${docHref(base, h)}${h.anchor ? `#${h.anchor}` : ''}` }))
    // a search box's fetch asks for JSON; the default page's form, without JavaScript, gets a page of results
    if (ctx.req.header('accept')?.includes('application/json')) return ctx.json({ hits })
    const results = (
      <ul className="boiler-docs-hits">
        {hits.map((h) => (
          <li key={h.href}><a href={h.href}>{h.title}</a><p>{h.excerpt}</p></li>
        ))}
        {!hits.length && <li>Nothing found.</li>}
      </ul>
    )
    const page: DocPage = { id: '_search', slug: '_search', title: `${labels.search}: ${q}`, icon: null, updatedAt: null, description: null, section: null, blocks: [] }
    return ctx.render(<c.Page view={{ ...view(snapshot, null, base), page }} body={results} />, { title: `${labels.search}${suffix}` })
  })
  const render = (ctx: Context, snapshot: DocSnapshot, page: DocPage, base: string) => {
    const v = view(snapshot, page, base)
    return ctx.render(<c.Page view={v} body={<DocBody view={v} components={c} />} />, { title: page.title + suffix, description: describe(page) })
  }
  app.get('/', async (ctx) => {
    const snapshot = await docs.current()
    if (!snapshot) return unavailable(ctx)
    const base = baseOf(ctx.req.path, '')
    // the page whose slug is empty is served here; otherwise the first page is
    const home = snapshot.pages.get('')
    if (home) return render(ctx, snapshot, home, base)
    const first = snapshot.pages.keys().next().value
    return first ? ctx.redirect(`${base}/${first}`) : ctx.render(<c.Page view={view(snapshot, null, base)} body={null} />, { ...notFound, title: `${labels.docs}${suffix}` })
  })
  // a slug may be a path: `examples/store`
  app.get('/:slug{.+}', async (ctx) => {
    const slug = ctx.req.param('slug')
    // the images, on this route rather than one of their own: a static export of docs without images has no
    // pattern left without pages
    if (slug.startsWith('files/')) return file(ctx, slug.slice('files/'.length))
    const snapshot = await docs.current()
    if (!snapshot) return unavailable(ctx)
    const base = baseOf(ctx.req.path, `/${slug}`)
    const page = snapshot.pages.get(slug)
    if (page) return render(ctx, snapshot, page, base)
    const renamed = docs.renamed(slug)
    if (renamed !== null) return ctx.redirect(docHref(base, { slug: renamed }), 301)
    return ctx.render(<c.Page view={view(snapshot, null, base)} body={null} />, notFound)
  })
  return app
}
