// The product as the brand kit decides it: its paint (field, signal, tone),
// its words. Until the kit knows `boiler`, Spunto's default paint stands in.
import { BRAND_NEUTRALS, BRAND_PRODUCT_BY_ID, PAINT_BY_ID, paintHex } from '@spunto/brand-kit'

export const PRODUCT = 'boiler'
export const SITE_URL = 'https://boiler.spunto.net'
export const REPO_URL = 'https://github.com/spuntodotnet/boiler'
export const NPM_URL = 'https://www.npmjs.com/package/@spunto/boiler'

const paints = PAINT_BY_ID as Record<string, (typeof PAINT_BY_ID)['cloud'] | undefined>
export const paint = paintHex(paints[PRODUCT] ?? PAINT_BY_ID.cloud)
export const neutrals = BRAND_NEUTRALS

const products = BRAND_PRODUCT_BY_ID as Record<string, (typeof BRAND_PRODUCT_BY_ID)['cloud'] | undefined>
export const known = products[PRODUCT] !== undefined
export const promise =
  products[PRODUCT]?.en.promise ??
  'A Hono app whose pages are React Server Components, built by Vite: a Zod-validated API with its OpenAPI document, server actions, and no JavaScript for what isn’t interactive.'
