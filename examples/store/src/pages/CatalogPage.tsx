import { type CatalogQuery, catalog, categories, price } from '../catalog'
import { SearchBox } from '../components/SearchBox'
import { AddToCart } from './AddToCart'
import { Tile } from './Tile'

// The catalogue's state is its URL (`/?q=kenya&category=coffee&sort=price-asc`):
// it can be shared, bookmarked, crawled, and a GET form drives it without JS.
export async function CatalogPage({ query }: { query: CatalogQuery }) {
  const products = await catalog.list(query)
  return (
    <>
      <h1>Coffee, and what to brew it with</h1>
      <SearchBox query={query} categories={categories} />
      <p className="muted" role="status">
        {products.length} product{products.length === 1 ? '' : 's'}
      </p>
      <ul className="grid">
        {products.map((p) => (
          <li key={p.id} className="product">
            <a href={`/products/${p.id}`}>
              <Tile product={p} />
              <strong>{p.name}</strong>
            </a>
            <span className="price">{price(p.price)}</span>
            <AddToCart id={p.id} back={`/?${new URLSearchParams(Object.entries(query).filter(([, v]) => v) as [string, string][])}`} />
          </li>
        ))}
      </ul>
      {!products.length && <p>Nothing matches. <a href="/">See everything</a>.</p>}
    </>
  )
}
