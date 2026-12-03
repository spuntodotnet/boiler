// The catalogue: the only code that knows where the products live. The pages
// and the JSON API both call it, with no HTTP between them.
import { z } from '@spunto/boiler/api'

export const Category = z.enum(['coffee', 'brewing', 'cups']).meta({ id: 'Category' })
export type Category = z.infer<typeof Category>

export const Product = z
  .object({
    id: z.string().meta({ example: 'ethiopia-guji' }),
    name: z.string(),
    category: Category,
    price: z.number().int().meta({ description: 'In cents' }),
    hue: z.number().int().meta({ description: 'The colour of its tile, 0–360' }),
    description: z.string(),
  })
  .meta({ id: 'Product' })
export type Product = z.infer<typeof Product>

export const Sort = z.enum(['featured', 'price-asc', 'price-desc', 'name'])
export type Sort = z.infer<typeof Sort>

export const CatalogQuery = z.object({
  q: z.string().trim().max(60).optional(),
  category: Category.optional(),
  sort: Sort.default('featured'),
})
export type CatalogQuery = z.input<typeof CatalogQuery>

export const categories: Record<Category, string> = { coffee: 'Coffee', brewing: 'Brewing', cups: 'Cups' }

// In the code for the demo: a real shop would have a database (Drizzle, Kysely…).
const products: Product[] = [
  { id: 'ethiopia-guji', name: 'Ethiopia Guji', category: 'coffee', price: 1450, hue: 18, description: 'Washed, floral and bright: bergamot, peach, black tea. 250 g, whole beans.' },
  { id: 'colombia-huila', name: 'Colombia Huila', category: 'coffee', price: 1290, hue: 32, description: 'Red apple and panela, a round body. The one to start with. 250 g.' },
  { id: 'kenya-nyeri', name: 'Kenya Nyeri', category: 'coffee', price: 1690, hue: 350, description: 'Blackcurrant, grapefruit, a juicy acidity. 250 g, light roast.' },
  { id: 'brazil-cerrado', name: 'Brazil Cerrado', category: 'coffee', price: 1090, hue: 28, description: 'Chocolate and hazelnut, low acidity: made for milk. 250 g.' },
  { id: 'decaf-peru', name: 'Decaf Peru', category: 'coffee', price: 1350, hue: 40, description: 'Sugar-cane decaffeinated, caramel and orange. All of the taste, none of the night.' },
  { id: 'v60', name: 'V60 dripper', category: 'brewing', price: 2400, hue: 200, description: 'Ceramic, size 02: one to three cups, a clean and bright cup.' },
  { id: 'aeropress', name: 'AeroPress', category: 'brewing', price: 3990, hue: 210, description: 'Immersion and pressure, unbreakable, travels well.' },
  { id: 'kettle', name: 'Gooseneck kettle', category: 'brewing', price: 6900, hue: 190, description: 'A thin, steady pour for filter coffee. 1 l, stovetop.' },
  { id: 'grinder', name: 'Hand grinder', category: 'brewing', price: 8900, hue: 220, description: 'Steel burrs, 40 settings, from espresso to cold brew.' },
  { id: 'scale', name: 'Brew scale', category: 'brewing', price: 4500, hue: 170, description: 'To the tenth of a gram, with a timer.' },
  { id: 'cup-white', name: 'Tasting cup', category: 'cups', price: 1800, hue: 260, description: 'Porcelain, 180 ml, thin-walled.' },
  { id: 'mug', name: 'Stoneware mug', category: 'cups', price: 2200, hue: 280, description: 'Hand-thrown, 300 ml, each one a little different.' },
]

export const catalog = {
  async list(query: CatalogQuery = {}) {
    const { q, category, sort } = CatalogQuery.parse(query)
    const words = q?.toLowerCase().split(/\s+/).filter(Boolean) ?? []
    const found = products.filter(
      (p) =>
        (!category || p.category === category) &&
        words.every((w) => `${p.name} ${p.description}`.toLowerCase().includes(w)),
    )
    if (sort === 'price-asc') found.sort((a, b) => a.price - b.price)
    if (sort === 'price-desc') found.sort((a, b) => b.price - a.price)
    if (sort === 'name') found.sort((a, b) => a.name.localeCompare(b.name))
    return found
  },
  async get(id: string) {
    return products.find((p) => p.id === id) ?? null
  },
}

export function price(cents: number) {
  return (cents / 100).toLocaleString('en-GB', { style: 'currency', currency: 'EUR' })
}
