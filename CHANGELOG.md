# Changelog

`@spunto/boiler` and `@spunto/create-boiler`, released together under the same version. Before 0.15: the
[GitHub releases](https://github.com/spuntodotnet/boiler/releases).

## 0.18.0

A body `route()` can't parse gets the answer the OpenAPI document announces, **backward compatible**: types, signatures
and the answers to readable bodies don't change.

- **Malformed JSON, malformed form data**: `route()` answers `400 { error, issues }` itself, in both its forms, with one
  issue whose `path` is empty. Before, Hono's `HTTPException` went to the app's `onError`, and one that didn't handle it
  answered 500. An `onError` that gave these errors a shape of its own no longer sees them. Everything else thrown —
  by a middleware, the schema, the handler, or a body that can't be read at all — still reaches it.
- **Malformed `multipart/form-data` reaches your app**: the server looked for a server action in it first, and failed
  with a 500 before any route ran.
- **A body sent without `Content-Type`, or with another one**, that the schema refuses: the error says so (`Expected a
  JSON body, sent with Content-Type: application/json`) instead of naming fields that were sent. An optional body still
  passes.

## 0.17.0

A click answers at once, **backward compatible**: without `<Loading>` nothing changes.

- **`@spunto/boiler/loading`**: `<Loading fallback={<Skeleton />}>` around `props.children` in your layout shows that
  skeleton 80 ms after a click (`delay`), at the top of the page, until the next page is on screen — instead of the
  old page, still, while the server answers. What the layout draws around it (header, sidebar) stays. `fallbacks`
  gives some addresses a skeleton of their own (`/listings`, `/listings/*`: the longest match wins).
- It keeps out of the way when it should: a page that answers sooner replaces the old one directly, a change of query
  only (a filter, a sort) keeps the page on screen, back and forward return to where the page was scrolled.

## 0.16.0

Docs in several languages, **backward compatible**: without the new options nothing changes — same pages, same
routes, same HTML.

- **`spuntoCms({ locale })`**: reads each page with `&locale=` (`GET /items/{id}?version=published&locale=en`); the tree
  is read as before, so slugs, order and URLs are the source's. A page without a usable translation comes with the
  source's text (`translationStatus: 'pending'`, `locale` = the source's). Pages keep `locale`, `availableLocales`,
  `translationStatus` and `translationUpToDate` (optional, on `SourcePage` and `DocPage`).
- **`createLocalizedDocs({ sources: { fr, en } })`**: one `Docs` per language, each with its own loop (5 minutes) and
  its own last good read — a language that fails keeps its previous pages and doesn't touch the others.
- **`docsRoutes(docs, { lang, sourceLang, peers, bases, origin, base, labels })`**, mountable under `/en/docs`:
  a page missing in `docs` — or there only with the source's text — is the source's page under a banner « This page is
  not yet translated — showing the French version » (with a link to it); never a 404 for a page the source has
  (404 only when neither has it). A translation made before the source's last change (`translationUpToDate === false`)
  gets a discreet « This translation may be out of date ». `view.notice` gives both to your own `Page`; the new
  `labels` (`notTranslated`, `notTranslatedLink`, `outOfDate`, `outOfDateLink`, `nothingFound`) default to English.
  `/_search` finds the pages of the language, then the source's it lacks; `/files` falls back too.
- **SEO**: `docAlternates()` — `hreflang` both ways (`fr`, `en`, `x-default`), `en` announced only when the page
  exists in English; `<link rel="canonical">` points at the French page while the English one is a stand-in. The routes
  draw the `<link>`s themselves (React hoists them to `<head>`); `view.seo` has them for your own page.
  `docSitemap()` gives the pairs for a sitemap. `docHref(bases, page, lang)` takes the bases of every language.

## 0.15.1

- **`docsRoutes()` in your docs' language**: `labels` (the titles of the pages it makes itself — not found, search,
  the empty docs — and its 503 text) and `description` (a page's `<meta name="description">`). English by default.
- **`staticSource()`**: a small Node `Buffer` given as a file's body is served as its own bytes, not the shared pool
  it is a view on.

## 0.15.0

- **Several builds in one process.** `loadBuild()` called once per build — an app and its public site, served by one
  server — no longer lets the build loaded last answer for the others: each finds its own client components and
  server actions ([#40](https://github.com/spuntodotnet/boiler/issues/40)). `@vitejs/plugin-rsc` looks them up through
  functions on `globalThis`; `vite build` now gives each build names of its own. Docs:
  [Several apps in one process](https://boiler.spunto.net/docs/deployment#several-apps-in-one-process).
- **Rebuild** an app built by an earlier version to serve it next to another: a build from before 0.15 still shares
  those names, and `loadBuild()` warns when it meets one beside another build. A single build is served as before.
