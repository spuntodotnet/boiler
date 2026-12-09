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
| `tests/e2e` | the browser tests (Playwright) and their fixture app |
| `site` | https://boiler.spunto.net, built with Boiler: the home in English and French (`site/src/pages/HomePage.tsx`, composed from `@spunto/design-system/marketing`; its words in `site/src/home/copy.ts`, its figures and their sources in `site/src/home/facts.ts`), its SEO and Open Graph images (`site/src/seo.tsx`, `site/public/og/`), all checked by `site/test`, the docs (MDX in `site/content/docs`), the site's own API, `llms.txt` |

## Develop

```sh
npm ci
npm run build       # the package, the example, the site
npm test            # the package's tests
npm run typecheck
npm run e2e         # in Chromium: tests/e2e (npx playwright install chromium once)
npm run bench       # the examples' sizes and timings (after the build)
cd site && npx vite # the site in dev, on :5173
```

Built on [`@vitejs/plugin-rsc`](https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-rsc); the
runtime's SSR and browser entries start from its starter example.

## Release

A tag `v<version>` (the version of `packages/boiler/package.json` and of `packages/create-boiler/package.json`,
kept equal) publishes `@spunto/boiler` and `@spunto/create-boiler` to npm
(`.github/workflows/release.yml`, npm trusted publishing).
