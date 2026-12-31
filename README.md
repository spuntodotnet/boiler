# Spunto Boiler

**A Hono app whose pages are React Server Components, built by Vite.** One app serves your JSON API and your
pages; pages are Hono routes rendering `async` server components; the API is validated by Zod, checked at compile
time and documented in OpenAPI 3.1; server actions work without JavaScript; the browser only gets what is
interactive.

**Docs and home: https://boiler.spunto.net** · npm: [`@spunto/boiler`](https://www.npmjs.com/package/@spunto/boiler) · MIT

```sh
npm create @spunto/boiler@latest my-app
```

```tsx
import { createApp } from '@spunto/boiler'

const app = createApp()
app.get('/', (c) => c.render(<Home />, { title: 'Hello' }))
export default app
```

## What is where

| | |
|---|---|
| `packages/boiler` | the framework, published as `@spunto/boiler`: the Vite plugin (`vite.ts`), the runtime (`runtime/`: server entry, `c.render`, SSR, hydration and navigation), `createApp` (`index.tsx`), `route` / `openapi` / `docs` (`api.ts`), the static export (`export.ts`), `boiler start` (`bin/`) |
| `packages/create-boiler` | `npm create @spunto/boiler`, published as `@spunto/create-boiler`: the CLI (`src/`) and the app it copies (`template/`, a workspace built and typechecked with the others) |
| `examples/` | example apps, one per use case, each runnable in StackBlitz from its docs page: `store` (a cart in a cookie, URL state), `dashboard` (streamed panels, server-drawn charts), `kanban` (server actions, drag and drop), `carnet` (a blog), `docs` (MDX, exported to static files) |
| `scripts/bench.mjs` | the examples' numbers (`npm run bench`, `--write` for the docs: `site/content/bench.json`) |
| `tests` | the browser tests (Playwright, `tests/e2e`) and their fixture app; those of a built app in Node (`*.test.mjs`: `boiler start`, stack traces, two builds in one process) |
| `site` | https://boiler.spunto.net, built with Boiler: the home in English and French (`site/src/pages/HomePage.tsx`, composed from `@spunto/design-system/marketing`; its words in `site/src/home/copy.ts`, its figures and their sources in `site/src/home/facts.ts`), its SEO and Open Graph images (`site/src/seo.tsx`, `site/public/og/`), all checked by `site/test`, the docs (written in Spunto CMS, see below), the site's own API, `llms.txt` |

## Develop

```sh
npm ci
npm run build       # the package, the example, the site
npm test            # the package's tests
npm run typecheck
npm run e2e         # in Chromium: tests/e2e (npx playwright install chromium once)
npm run bench       # the examples' sizes and timings (after the build); --write, then docs:bench (below)
cd site && npx vite # the site in dev, on :5173
```

Built on [`@vitejs/plugin-rsc`](https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-rsc); the
runtime's SSR and browser entries start from its starter example.

## The docs

The docs of https://boiler.spunto.net/docs are written in [Spunto CMS](https://cms.spunto.net) — the list « Doc
Boiler » of the workspace Work — and served by the framework's own module, `@spunto/boiler/docs` (`site/src/docs.ts`):
the site reads the published pages when it starts and every 5 minutes. A page's address, description and section
are its properties `slug`, `description` and `section`; its sub-pages are its sections' pages (the examples).

- **Write**: edit a page in the CMS and publish it; the site shows it within 5 minutes, no deploy.
- **Preview**: `CMS_API_KEY=<a key of the workspace> npx vite` in `site/` serves the published pages on :5173.
- **Without a key** (development, CI, the tests): the site serves `site/content/docs.json`, a snapshot of the CMS.
  `CMS_API_KEY=… npm run docs:snapshot -w boiler-site` writes it again; commit it with the change it documents.
  `DOCS_SOURCE=snapshot` serves it even with a key.
- **The numbers** of the examples: after `npm run bench -- --write`, `CMS_API_KEY=… npm run docs:bench -w boiler-site`
  (an editor's key) writes their tables in the CMS.
- **The import** of the MDX the docs were written in until 0.14 (`site/scripts/docs-import.ts`): replayable, it reads
  them from git and writes the list over, page by page — what was written in the CMS since is lost on those pages.

### Docs in several languages (0.16)

`@spunto/boiler/docs` serves docs written in one language and translated in the CMS, one `docsRoutes()` per language:

```tsx
const docs = createLocalizedDocs({ sources: {
  fr: spuntoCms({ workspace, collection, apiKey }),
  en: spuntoCms({ workspace, collection, apiKey, locale: 'en' }), // `&locale=en` on each page
} })
const bases = { fr: '/docs', en: '/en/docs' }
app.route('/docs', docsRoutes(docs.fr, { lang: 'fr', bases, origin, peers: { en: docs.en } }))
app.route('/en/docs', docsRoutes(docs.en, { lang: 'en', bases, origin, peers: { fr: docs.fr } }))
```

A page not translated yet is the source's page under a banner (never a 404), its `canonical` is the source's page, and
`hreflang` announces English only when the page exists in English. `docSitemap()` gives the sitemap's pairs. Without
`lang`, `docsRoutes()` is what it was. This site's docs are written in English: it has no `/en/docs`.

## A skeleton at the click (0.17)

Without anything, page A stays on screen until the server has answered for page B. `<Loading>`, in the layout, shows
a skeleton in its place 80 ms after the click, from the top of the page:

```tsx
import { Loading } from '@spunto/boiler/loading'

<main>
  <Loading fallback={<PageSkeleton />} fallbacks={{ '/listings/*': <ListingSkeleton /> }}>{props.children}</Loading>
</main>
```

It covers the wait for the first byte of the page. To make that wait short, render the page at once and put its slow
reads in `async` components under `<Suspense>`.

## Release

A tag `v<version>` (the version of `packages/boiler/package.json` and of `packages/create-boiler/package.json`,
kept equal) publishes `@spunto/boiler` and `@spunto/create-boiler` to npm
(`.github/workflows/release.yml`, npm trusted publishing). What each version changes: `CHANGELOG.md`.
