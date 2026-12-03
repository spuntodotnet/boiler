# Pulse — a dashboard

An example of [Spunto Boiler](https://boiler.spunto.net/docs/examples/dashboard): four panels, each fed by a slow query,
streamed in one response as each query answers; charts drawn on the server as SVG; one client component, a live tile
polling the typed API.

```sh
npx degit spuntodotnet/boiler/examples/dashboard my-dashboard && cd my-dashboard
npm install && npm run dev
```

| | |
|---|---|
| `src/pages/DashboardPage.tsx` | the panels, each an `async` component in its `<Suspense>` |
| `src/pages/charts.tsx` | the area chart and the bars: SVG and HTML, no library |
| `src/warehouse.ts` | the pretend warehouse: slow queries, generated numbers |
| `src/api.ts` | the same numbers as JSON, at `/api/docs` |
| `src/components/LiveTile.tsx` | the client component: `hc<Api>` polling `/api/live` |
