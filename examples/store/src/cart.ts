// The cart lives in a cookie: no session store, and it works without
// JavaScript. Pages read it from Hono's context; the routes of app.tsx write it.
import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { catalog, type Product } from './catalog'

export type Cart = Map<string, number>
export type CartLine = { product: Product; quantity: number }

const COOKIE = 'cart'
const MAX = 20

// `ethiopia-guji:2,v60:1`: short, readable, nothing secret in it.
export function readCart(c: Context): Cart {
  const cart: Cart = new Map()
  for (const part of (getCookie(c, COOKIE) ?? '').split(',')) {
    const [id, n] = part.split(':')
    const quantity = Number(n)
    if (id && Number.isInteger(quantity) && quantity > 0) cart.set(id, Math.min(quantity, MAX))
  }
  return cart
}

export function writeCart(c: Context, cart: Cart) {
  const value = [...cart].filter(([, n]) => n > 0).map(([id, n]) => `${id}:${Math.min(n, MAX)}`).join(',')
  setCookie(c, COOKIE, value, { path: '/', httpOnly: true, sameSite: 'Lax', maxAge: 60 * 60 * 24 * 30 })
}

export async function cartLines(cart: Cart): Promise<CartLine[]> {
  const lines = await Promise.all(
    [...cart].map(async ([id, quantity]) => ({ product: await catalog.get(id), quantity })),
  )
  // a product gone from the catalogue since the cookie was written
  return lines.filter((l): l is CartLine => l.product !== null)
}

export function count(cart: Cart) {
  return [...cart.values()].reduce((a, b) => a + b, 0)
}

// Placed orders, in memory for the demo: the order page is a GET of its own,
// reached by a redirect, so a reload doesn't order twice.
const placed = new Map<string, CartLine[]>()

export const orders = {
  place(lines: CartLine[]) {
    const id = crypto.randomUUID().slice(0, 8)
    placed.set(id, lines)
    if (placed.size > 500) placed.delete(placed.keys().next().value!)
    return id
  },
  get(id: string) {
    return placed.get(id) ?? null
  },
}
