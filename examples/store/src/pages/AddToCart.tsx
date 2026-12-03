// A plain HTML form to a Hono route (POST /cart/add): it works before, during
// and without JavaScript, and sends none.
export function AddToCart({ id, back }: { id: string; back: string }) {
  return (
    <form method="post" action="/cart/add">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="back" value={back} />
      <button className="add">Add to cart</button>
    </form>
  )
}
