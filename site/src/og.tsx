import { SpuntoLogo } from '@spunto/design-system/brand'
import { Backdrop, Emphasis } from '@spunto/design-system/marketing'
import { SITE_URL, promise, promiseFr } from './brand'
import { type DocPage, pageBySlug, pages } from './docs'

// The images a link to the site shows once shared (Open Graph, X): one per public page, 1200×630 PNGs in
// public/og/, committed. They are drawn by `OgCard` below, served by the dev server only (`/__og/…`, app.tsx) and
// captured by scripts/og.ts with a headless Chrome: `npm run og -w boiler-site` after a change of a title, of the
// card or of the brand. The address in the tags is the production site's (`SITE_URL`), never the request's: a page
// rendered on a worker or behind a proxy still points to the image the world can fetch.

export const OG_SIZE = { width: 1200, height: 630 }

const docFile = (page: DocPage) => `/og/docs/${page.slug}.png`

/** What a page's tags say about its image: its file (a path of public/), and its alt text. */
export function ogImage(path: string): { file: string; alt: string } {
  const slug = path === '/docs' ? 'index' : path.startsWith('/docs/') ? path.slice('/docs/'.length) : undefined
  const page = slug ? pageBySlug.get(slug) : undefined
  if (page) return { file: docFile(page), alt: `${page.title} — the Spunto Boiler docs` }
  if (path === '/fr') return { file: '/og/fr.png', alt: `Spunto Boiler : ${promiseFr}` }
  // the home, and the pages without one of their own (the search, a 404): the home's
  return { file: '/og/home.png', alt: `Spunto Boiler: ${promise}` }
}

/** Every card to capture: where the dev server draws it, and the file it becomes. */
export function ogCards(): { path: string; file: string }[] {
  return [{ path: '/__og/home', file: '/og/home.png' }, { path: '/__og/fr', file: '/og/fr.png' }, ...pages.map((p) => ({ path: `/__og/docs/${p.slug}`, file: docFile(p) }))]
}

/** The card of `/__og/home` or `/__og/docs/<slug>`, or nothing. */
export function ogCardFor(slug: string) {
  if (slug === 'home') return <OgCard kicker="Open source · MIT · on Hono and Vite" title="React Server Components, *without Next.js*." text={promise} code="npm i @spunto/boiler hono zod react react-dom" />
  if (slug === 'fr') return <OgCard kicker="Open source · MIT · sur Hono et Vite" title="Les React Server Components, *sans Next.js*." text={promiseFr} code="npm i @spunto/boiler hono zod react react-dom" />
  const page = slug.startsWith('docs/') ? pageBySlug.get(slug.slice('docs/'.length)) : undefined
  if (!page) return null
  return <OgCard kicker={`Docs · ${page.section}`} title={page.title} text={page.description} path={page.href} />
}

/** 1200×630, on Boiler's field: the mark and the name, a kicker, a title, a line, and a command or the page's address. */
function OgCard({ kicker, title, text, code, path }: { kicker: string; title: string; text: string; code?: string; path?: string }) {
  return (
    <div id="og" data-surface="field" className="relative isolate flex flex-col overflow-hidden bg-surface px-[72px] py-[64px] text-surface-foreground" style={OG_SIZE}>
      <Backdrop kind="dots-glow" origin="top-right" />
      <div className="relative flex items-center gap-4">
        <SpuntoLogo variant="glyph" tone="boiler" size={56} />
        <span className="text-[34px] font-semibold tracking-[-0.01em]">
          Spunto <span className="text-surface-accent">Boiler</span>
        </span>
      </div>
      <div className="relative mt-auto flex flex-col gap-5">
        <p className="m-0 font-mono text-[20px] uppercase tracking-[0.2em] text-surface-accent">{kicker}</p>
        <h1 className={`m-0 max-w-[22ch] font-display leading-[1.02] tracking-[-0.025em] text-balance ${title.length > 26 ? 'text-[72px]' : 'text-[92px]'}`}>
          <Emphasis text={title} />
        </h1>
        <p className="m-0 max-w-[46ch] text-[26px] leading-snug text-surface-muted">{text}</p>
      </div>
      <div className="relative mt-9 flex items-center justify-between gap-6 border-t border-surface-line pt-6 font-mono text-[20px]">
        {code && (
          <span>
            <span className="text-surface-accent">$ </span>
            {code}
          </span>
        )}
        <span className="text-surface-muted">{new URL(SITE_URL).host + (path ?? '')}</span>
      </div>
    </div>
  )
}
