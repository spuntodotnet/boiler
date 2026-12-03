import type { Product } from '../catalog'

// The product's picture, drawn: no image to host for a demo.
export function Tile({ product, large }: { product: Product; large?: boolean }) {
  const initials = product.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  return (
    <div
      className={large ? 'tile large' : 'tile'}
      style={{ background: `linear-gradient(135deg, hsl(${product.hue} 55% 62%), hsl(${product.hue + 25} 45% 38%))` }}
      aria-hidden
    >
      {initials}
    </div>
  )
}
