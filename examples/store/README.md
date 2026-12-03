# Comptoir — a store

An example of [Spunto Boiler](https://boiler.spunto.net/docs/examples/store): a catalogue searched by its URL, product
pages, a cart kept in a cookie, an order. Everything works without JavaScript; the only client component is the search
box, which filters as you type.

```sh
npx degit spuntodotnet/boiler/examples/store my-store && cd my-store
npm install && npm run dev
```

| | |
|---|---|
| `src/app.tsx` | the routes: pages, the cart's forms (POST then redirect), the order |
| `src/catalog.ts` | the products and their Zod schemas, shared by the pages and the API |
| `src/cart.ts` | the cart in a cookie, read by pages and routes through Hono's context |
| `src/api.ts` | `/api/products`, validated, documented at `/api/docs` |
| `src/components/SearchBox.tsx` | the client component: `navigate()` and `useNavigation()` |
