import '../styles.css' // CSS imported by a server component is injected by itself
import { type LayoutProps, Meta } from '@spunto/boiler'
import { getContext } from 'hono/context-storage'
import { count, readCart } from '../cart'

export function Layout(props: LayoutProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <Meta title={props.title} description={props.description} />
      </head>
      <body>
        <header className="bar">
          <a href="/" className="brand">Comptoir</a>
          <CartLink />
        </header>
        <main>{props.children}</main>
        <footer>
          A store built with <a href="https://boiler.spunto.net">Boiler</a>: the catalogue, the product pages and the
          cart are Server Components; the search box is the only JavaScript. <a href="/api/docs">The API</a>.
        </footer>
      </body>
    </html>
  )
}

// A server component reading the request: Hono's `getContext()`, set by
// `contextStorage()` in app.tsx.
function CartLink() {
  const n = count(readCart(getContext()))
  return (
    <a href="/cart" className="cart-link">
      Cart <span className="badge">{n}</span>
    </a>
  )
}
