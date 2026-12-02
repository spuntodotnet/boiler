// The product as the brand kit decides it (`@spunto/brand-kit`, product
// `boiler`): its paint — field, signal, tone — and its words.
import { BRAND_NEUTRALS, BRAND_PRODUCT_BY_ID, PAINT_BY_ID, paintHex } from '@spunto/brand-kit'

export const SITE_URL = 'https://boiler.spunto.net'
export const REPO_URL = 'https://github.com/spuntodotnet/boiler'
export const NPM_URL = 'https://www.npmjs.com/package/@spunto/boiler'

export const paint = paintHex(PAINT_BY_ID.boiler)
export const neutrals = BRAND_NEUTRALS
export const promise = BRAND_PRODUCT_BY_ID.boiler.en.promise
