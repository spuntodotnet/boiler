import { catalog, categories, type Product, price } from '../catalog'
import { AddToCart } from './AddToCart'
import { Tile } from './Tile'

export async function ProductPage({ product }: { product: Product }) {
  const related = (await catalog.list({ category: product.category })).filter((p) => p.id !== product.id).slice(0, 3)
  return (
    <>
      <a href={`/?category=${product.category}`} className="back">← {categories[product.category]}</a>
      <article className="detail">
        <Tile product={product} large />
        <div>
          <h1>{product.name}</h1>
          <p className="price">{price(product.price)}</p>
          <p>{product.description}</p>
          <AddToCart id={product.id} back={`/products/${product.id}`} />
        </div>
      </article>
      <h2>Also in {categories[product.category].toLowerCase()}</h2>
      <ul className="grid">
        {related.map((p) => (
          <li key={p.id} className="product">
            <a href={`/products/${p.id}`}>
              <Tile product={p} />
              <strong>{p.name}</strong>
            </a>
            <span className="price">{price(p.price)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
