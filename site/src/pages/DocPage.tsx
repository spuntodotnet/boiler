import { type DocNode, type DocSnapshot, docSections, type DocView } from '@spunto/boiler/docs'
import { docsComponents } from '@spunto/design-system/boiler'
import { DocsLayout, DocsNav, DocsPageHeader, DocsPager, DocsProse, DocsToc } from '@spunto/design-system/docs'
import type { ComponentProps, ReactNode } from 'react'
import { SITE_URL } from '../brand'
import { Search } from '../components/Search'
import { hrefOf, sectionOf } from '../docs'
import { Example } from '../examples'

// The docs (`docsRoutes()` in app.tsx) drawn by the design system: its blocks (`docsComponents()`: snippets highlighted
// on the server, with a copy button), in its frame, with what this site adds — the tree in its sections, the
// section over the title and the description under it, this site's search box, and its own links.

const blocks = docsComponents()

/** A page's links: an address of this site is followed here (the CMS only takes absolute ones), others open a tab. */
function Link({ href, page, children }: ComponentProps<typeof blocks.Link>) {
  const local = href.startsWith(`${SITE_URL}/`) ? href.slice(SITE_URL.length) : href
  return page || local.startsWith('/') || local.startsWith('#') ? (
    <a href={local} className="font-medium text-primary hover:underline">
      {children}
    </a>
  ) : (
    <blocks.Link href={href}>{children}</blocks.Link>
  )
}

/** A bookmark: an example in StackBlitz is its playground (examples.tsx), anything else the design system's card. */
function Bookmark({ href, title }: { href: string; title: string }) {
  const stackblitz = href.match(/^https:\/\/stackblitz\.com\/github\/spuntodotnet\/boiler\/tree\/main\/examples\/(\w+)\?file=([^&]+)/)
  return stackblitz ? <Example name={stackblitz[1]!} file={decodeURIComponent(stackblitz[2]!)} /> : <blocks.Bookmark href={href} title={title} />
}

/** The tree of the docs in its sections, and the search over it. */
export function DocsNavigation({ docs, current, query }: { docs: DocSnapshot | null; current?: string; query?: string }) {
  const item = (n: DocNode): ComponentProps<typeof DocsNav>['sections'][number]['items'][number] => ({
    label: n.title,
    href: hrefOf(n),
    active: n.id === current,
    items: n.children.map(item),
  })
  const sections = docs ? docSections(docs.tree).map((s) => ({ title: s.title ?? undefined, items: s.nodes.map(item) })) : []
  return <DocsNav label="Documentation" collapsible={false} counts={false} top={<Search initial={query} />} sections={sections} />
}

/** A page of the docs' frame that isn't one of its pages: the search's results, a 404. */
export function DocsFrame({ docs, title, kicker, query, children }: { docs: DocSnapshot | null; title: string; kicker: string; query?: string; children: ReactNode }) {
  return (
    <DocsLayout drawerLabel={title} nav={<DocsNavigation docs={docs} query={query} />}>
      <article>
        <DocsPageHeader kicker={kicker} title={title} />
        <DocsProse>{children}</DocsProse>
      </article>
    </DocsLayout>
  )
}

function Page({ view, body }: { view: DocView; body: ReactNode }) {
  const { page, docs } = view
  // the module's own search page (`/docs/_search`, without JavaScript) has a page that isn't in the tree
  if (!page || !docs.slugs.has(page.id))
    return (
      <DocsFrame docs={docs} title={page ? page.title : 'Nothing here'} kicker={page ? 'Search' : '404'}>
        {body ?? <p>This page doesn’t exist. The search on the left finds the rest.</p>}
      </DocsFrame>
    )
  const link = (n: DocNode | null) => n && { label: n.title, href: hrefOf(n), kicker: sectionOf(docs, docs.pages.get(n.slug)!) ?? undefined }
  const toc = view.headings.filter((h) => h.level <= 3).map((h) => ({ id: h.anchor, text: h.text, level: h.level }))
  return (
    <DocsLayout drawerLabel={page.title} nav={<DocsNavigation docs={docs} current={page.id} />} toc={toc.length > 1 ? <DocsToc headings={toc} /> : undefined}>
      <article>
        <DocsPageHeader
          // a sub-page says what it is under: its breadcrumbs, not its section again
          kicker={view.breadcrumbs.length ? undefined : (sectionOf(docs, page) ?? undefined)}
          title={page.title}
          lead={page.description}
          breadcrumbs={view.breadcrumbs.map((n) => ({ label: n.title, href: hrefOf(n) }))}
        />
        <DocsProse>{body}</DocsProse>
        <DocsPager prev={link(view.prev)} next={link(view.next)} />
      </article>
    </DocsLayout>
  )
}

/** What `docsRoutes()` draws the docs with. */
export const components = { ...blocks, Page, Link, Bookmark }
