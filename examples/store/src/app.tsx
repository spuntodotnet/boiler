import { createApp } from '@spunto/boiler'
import { route, z } from '@spunto/boiler/api'
import { contextStorage } from 'hono/context-storage'
import { api } from './api'
import { cartLines, orders, readCart, writeCart } from './cart'
import { CatalogQuery, catalog } from './catalog'
import { CartPage } from './pages/CartPage'
import { CatalogPage } from './pages/CatalogPage'
import { Layout } from './pages/Layout'
import { NotFoundPage } from './pages/NotFoundPage'
import { ProductPage } from './pages/ProductPage'
import { ThanksPage } from './pages/ThanksPage'

// A shop: a catalogue searched by its URL, product pages, a cart kept in a
// cookie. Everything works without JavaScript; the only client component is
// the search box, which filters as you type.
const app = createApp({ layout: Layout })

app.get('/healthz', (c) => c.text('ok'))
app.route('/api', api)

// Hono's own context storage: a server component (the cart link of the
// layout) can read the request with `getContext()`, like a handler.
app.use(contextStorage())

app.get('/', async (c) => {
  // a GET form sends its empty fields too (`?q=&category=`): they mean "any"
  const params = Object.fromEntries(Object.entries(c.req.query()).filter(([, v]) => v))
  const parsed = CatalogQuery.safeParse(params)
  const query = parsed.success ? parsed.data : CatalogQuery.parse({})
  return c.render(<CatalogPage query={query} />, {
    title: query.q ? `“${query.q}” — Comptoir` : 'Comptoir — coffee and what to brew it with',
    description: 'A store built with Boiler: Server Components, a cart in a cookie, no JavaScript needed.',
  })
})

app.get('/products/:id', async (c) => {
  const product = await catalog.get(c.req.param('id'))
  if (!product) return c.notFound()
  return c.render(<ProductPage product={product} />, {
    title: `${product.name} — Comptoir`,
    description: product.description,
  })
})

app.get('/cart', async (c) => {
  const lines = await cartLines(readCart(c))
  return c.render(<CartPage lines={lines} />, { title: 'Your cart — Comptoir' })
})

// The cart's forms post to plain Hono routes: a server action doesn't see the
// request, and the cart is a cookie. Post, then redirect (303): the back
// button and a reload never post twice.
const back = z.string().regex(/^\/(?!\/)/).catch('/cart')

app.post(
  '/cart/add',
  route(
    { hidden: true, form: z.object({ id: z.string(), back }), responses: { 303: { description: 'Back to the form' } } },
    async (c) => {
      const { id, back } = c.req.valid('form')
      const cart = readCart(c)
      if (await catalog.get(id)) cart.set(id, (cart.get(id) ?? 0) + 1)
      writeCart(c, cart)
      return c.redirect(back, 303)
    },
  ),
)

app.post(
  '/cart/set',
  route(
    {
      hidden: true,
      form: z.object({ id: z.string(), quantity: z.coerce.number().int().min(0).max(20) }),
      responses: { 303: { description: 'To the cart' } },
    },
    (c) => {
      const { id, quantity } = c.req.valid('form')
      const cart = readCart(c)
      if (quantity === 0) cart.delete(id)
      else cart.set(id, quantity)
      writeCart(c, cart)
      return c.redirect('/cart', 303)
    },
  ),
)

app.post('/checkout', async (c) => {
  const lines = await cartLines(readCart(c))
  if (!lines.length) return c.redirect('/cart', 303)
  const id = orders.place(lines)
  writeCart(c, new Map())
  return c.redirect(`/orders/${id}`, 303)
})

app.get('/orders/:id', (c) => {
  const lines = orders.get(c.req.param('id'))
  if (!lines) return c.notFound()
  return c.render(<ThanksPage lines={lines} />, { title: 'Thank you — Comptoir' })
})

app.notFound((c) => c.render(<NotFoundPage />, { title: 'Not found — Comptoir', status: 404 }))

export default app
