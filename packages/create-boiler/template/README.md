# boiler-app

A [Boiler](https://boiler.spunto.net) app: a Hono app whose pages are React Server Components, built by Vite.

```sh
npm run dev        # http://localhost:5173, hot reload of server and client components
npm run build      # vite build: dist/
npm start          # boiler start: the build on http://localhost:3000 (PORT to change it)
npm run typecheck
```

| | |
|---|---|
| `src/app.tsx` | the app: a Hono app (`createApp()`), its pages and its API |
| `src/Layout.tsx` | the document around every page |
| `src/Home.tsx` | a page: a server component, which ships no JavaScript |
| `src/Counter.tsx` | a client component (`'use client'`), the only code the browser receives |
| `src/api.ts` | the JSON API, validated by Zod, documented on `/api/docs` |
| `Dockerfile` | the production image, on port 8080 |

Docs: https://boiler.spunto.net/docs
