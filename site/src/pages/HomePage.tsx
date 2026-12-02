import { publishedHome } from '@spunto/brand-kit/home'
import { Home } from '../components/Home'
import { PRODUCT, promise } from '../brand'

const published = publishedHome(PRODUCT as Parameters<typeof publishedHome>[0]) !== undefined

export function HomePage() {
  return published ? <Home product={PRODUCT} locale="en" /> : <Interim />
}

// Until the brand kit publishes Boiler's edition: the claim and the three moves.
function Interim() {
  return (
    <main className="interim">
      <section className="hero">
        <p className="kicker">Open source · MIT · React Server Components without Next.js</p>
        <h1>
          Hono behind, <em>Server Components in front.</em>
        </h1>
        <p className="lede">{promise}</p>
        <pre className="install">
          <code>npm i @spunto/boiler hono zod react react-dom</code>
        </pre>
        <p className="actions">
          <a className="button primary" href="/docs/quickstart">Get started</a>
          <a className="button" href="/docs">Read the docs</a>
        </p>
      </section>
    </main>
  )
}
