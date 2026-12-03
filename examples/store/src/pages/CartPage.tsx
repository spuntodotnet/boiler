import type { CartLine } from '../cart'
import { price } from '../catalog'

export function total(lines: CartLine[]) {
  return lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0)
}

export function CartPage({ lines }: { lines: CartLine[] }) {
  if (!lines.length) {
    return (
      <>
        <h1>Your cart</h1>
        <p>It is empty. <a href="/">Back to the shop</a>.</p>
      </>
    )
  }
  return (
    <>
      <h1>Your cart</h1>
      <table className="cart">
        <tbody>
          {lines.map(({ product, quantity }) => (
            <tr key={product.id}>
              <td>
                <a href={`/products/${product.id}`}>{product.name}</a>
              </td>
              <td>
                <form method="post" action="/cart/set" className="quantity">
                  <input type="hidden" name="id" value={product.id} />
                  <input type="number" name="quantity" defaultValue={quantity} min={0} max={20} aria-label={`Quantity of ${product.name}`} />
                  <button>Update</button>
                </form>
              </td>
              <td className="price">{price(product.price * quantity)}</td>
              <td>
                <form method="post" action="/cart/set">
                  <input type="hidden" name="id" value={product.id} />
                  <input type="hidden" name="quantity" value="0" />
                  <button className="link">Remove</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={2}>Total</th>
            <td className="price">{price(total(lines))}</td>
            <td />
          </tr>
        </tfoot>
      </table>
      <form method="post" action="/checkout">
        <button className="add">Place the order</button>
      </form>
    </>
  )
}
