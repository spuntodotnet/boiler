import type { CartLine } from '../cart'
import { price } from '../catalog'
import { total } from './CartPage'

export function ThanksPage({ lines }: { lines: CartLine[] }) {
  return (
    <>
      <h1>Thank you</h1>
      <p>
        Your order of {lines.reduce((n, l) => n + l.quantity, 0)} item(s), {price(total(lines))}, is on its way (not
        really: this is a demo, nothing was charged).
      </p>
      <p><a href="/">Back to the shop</a></p>
    </>
  )
}
