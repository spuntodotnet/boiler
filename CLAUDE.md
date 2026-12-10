# Spunto Boiler

A Hono app whose pages are React Server Components, built by Vite: the framework `@spunto/boiler`
(`packages/boiler`), `npm create @spunto/boiler` (`packages/create-boiler`: its `template/` is the app a stranger
starts from, built and typechecked as a workspace, created from the packed packages by `test/scaffold.sh` in CI), an example app (`examples/carnet`) and its site, https://boiler.spunto.net (`site/`, built
with Boiler itself). README.md says what is where. Public repository, MIT: write as for strangers.

## Rules

- **Plain Hono.** `createApp()` is `new Hono()` plus one renderer middleware; `route()` is a Hono handler or
  middleware; `openapi()` reads `app.routes`. Never a subclass, never a wrapper the user has to learn: what Hono
  documents must keep working.
- **The runtime is small and read.** `packages/boiler/src/runtime/` starts from `@vitejs/plugin-rsc`'s starter
  (`entry.ssr.tsx`, `entry.browser.tsx`, `error-boundary.tsx`); what Boiler changed there is commented. Keep the
  whole package small enough to read in an evening (about 2,000 lines with comments, at 0.12): every addition
  earns its place.
- **Wire conventions are a contract** with apps already deployed (an old tab talks to a new server): `?__rsc`,
  `x-rsc-action`, `$ACTION_` fields, `?__nojs`, `data-reload`, `data-navigating`, and the exports of
  `@spunto/boiler/navigation`. Add, don't rename.
- **Types are a feature.** `route()`'s response check and `hc` inference are tested by type tests
  (`packages/boiler/test`, `npm run typecheck`): a change that makes them `any` is a regression even if it compiles.
- **The docs are part of the change.** A behaviour that changes or appears updates the docs, written in **Spunto
  CMS** — the list « Doc Boiler » (`BDOC`) of the workspace Work, https://cms.spunto.net — and served by
  `@spunto/boiler/docs` (`site/src/docs.ts`): edit the page (and « Reference » for an export), **publish** it, then
  `CMS_API_KEY=… npm run docs:snapshot -w boiler-site` and commit `site/content/docs.json`, the snapshot the site
  serves without a key (dev, CI, the tests). A page's address, description and section are its properties `slug`
  (`/` for /docs itself, `examples/store` under a parent), `description`, `section`. `llms.txt` and the search read
  them. After `node scripts/bench.mjs --write`: `npm run docs:bench -w boiler-site` writes the numbers' tables.
- **The home page changes here**, in `site/src/pages/HomePage.tsx`: JSX composed from the design system's
  landing-page kit (`@spunto/design-system/marketing`: `Hero`, `Band`, `Stats`, `FeatureGrid`, `Steps`, `Faq`,
  `CtaBand`; the 3D from `/three`), in English on `/` and French on `/fr`: its words in `site/src/home/copy.ts`, both
  languages. Its figures live in `site/src/home/facts.ts`, each with its source; `site/test/home.test.tsx` fails when
  the page prints a figure that isn't one of them. The bar and the footer of every page are the design system's
  `SiteHeader`/`SiteFooter` (`site/src/Layout.tsx`, with the language switch); the site is Tailwind v4 on the design
  system's tokens (`data-product="boiler"`, light and dark). The brand kit (`@spunto/brand-kit`) only gives the
  product's words and the family's products. The docs are in English only.
- **SEO and shared links** (`site/src/seo.tsx`, `site/src/og.tsx`): every absolute address starts with `SITE_URL`
  (`site/src/origin.ts`), never with the request's host. Canonical, `hreflang`, Open Graph/X, JSON-LD and the sitemap
  come from there; the home's Open Graph images are PNGs in `site/public/og/`, drawn by `OgCard` and captured by
  `npm run og -w boiler-site` (after a change of the card); a docs page's is drawn by the server from its title
  (`/og/docs/<slug>.png`, `site/src/server/og-image.tsx`). `site/test/seo.test.ts` checks every
  public page on the build and on the static export (`dist/static`, written by every build of the site).
- Comments say why, in English, in the voice of the existing code.

## Working on it

```sh
npm ci && npm run build     # the packages (tsc), the template, the example, the site
npm test                    # the tests (vitest): validation, OpenAPI, the template's copy; the site's figures and SEO (after the build)
npm run typecheck           # the packages, the type tests, the template, the example, the site, the e2e fixture
bash packages/create-boiler/test/scaffold.sh   # after the build: a new app from the packed packages, served
npm run e2e                 # in Chromium (after the build): tests/e2e, against the fixture and the example
npm run test:traces         # a production server's stack traces name the source line, each error logged once
npm run test:start          # boiler start on SIGTERM: requests under way finish, idle keep-alives closed, SHUTDOWN_TIMEOUT
npm run test:builds         # two builds loaded in one process (loadBuild twice), answered in turn
```

Nothing about rendering, navigation or actions is proven without a browser: a behaviour of the runtime gets a spec in
`tests/e2e` (the fixture app, `tests/e2e/fixture`, built to `build/` by `vite build --outDir build`, has slow and
streamed pages, anchors, a JSON route and client components in its layout; `npx playwright install chromium` once),
JavaScript on and off. CI runs them on every PR.

## Run it (Spunto worker)

The Spunto project « Spunto Boiler » starts everything by itself (`scripts/init.sh`, `scripts/start.sh`, under
process-compose: `pc attach`, `pc process logs <process> -f`):

| | |
|---|---|
| `:3000` | **the site's build**, as boiler.spunto.net serves it (`boiler start`): the link to give the human who tests |
| `:3001` | **the example's build** (`examples/carnet`) |
| `:5173` | the site in dev (Vite, hot reload): to iterate |
| `:5174` | the example in dev |
| `package` | `tsc --watch` of `packages/boiler`: the dev servers import its `dist/` |

Iterate on the dev servers; the `Stop` hook (`scripts/stop-hook.sh`) rebuilds :3000 / :3001 at the end of each
turn when their sources changed. After a change of dependencies: `bash scripts/catch-up.sh --no-pull`.
A second instance: another port (`PORT=3100 npx boiler start` in a built app, `npx vite --port 5180`).

## Release and deploy

- **npm**: a tag `v<version>` (= `packages/boiler/package.json` = `packages/create-boiler/package.json`: bump both)
  → `.github/workflows/release.yml`: tests, then `@spunto/boiler` and `@spunto/create-boiler` published with provenance (npm trusted publishing, no token) and a GitHub release.
- **The site**: every push to `main` touching it → `.github/workflows/site.yml` pushes
  `europe-west1-docker.pkg.dev/mythic-emissary-382620/boiler/app:latest`; Spunto Cloud (org Hammerbot, project
  « Spunto Boiler », service `site`, port 8080, `/healthz`) is switched to it by the org's deployer within ~2 min
  (coderhammer/work, `cloud-deployer/`). Its docs come from the CMS with the service's `CMS_API_KEY` (a viewer's key
  of the workspace Work); without it, the snapshot of the commit. A page published in the CMS is on the site within
  5 minutes, without a deploy. The site uses the workspace's package, not the npm one.
