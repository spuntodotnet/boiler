# Changelog

`@spunto/boiler` and `@spunto/create-boiler`, released together under the same version. Before 0.15: the
[GitHub releases](https://github.com/spuntodotnet/boiler/releases).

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
