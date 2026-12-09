// The product as the brand kit decides it (`@spunto/brand-kit`, product `boiler`): its words, and its field
// for the browser's bar (`theme-color`). The colours of the pages come from the design system
// (`data-product="boiler"`), which the kit generates.
import { BRAND_PRODUCT_BY_ID, PAINT_BY_ID, paintHex } from '@spunto/brand-kit'

export { SITE_URL } from './origin'
export const REPO_URL = 'https://github.com/spuntodotnet/boiler'
export const NPM_URL = 'https://www.npmjs.com/package/@spunto/boiler'

export const paint = paintHex(PAINT_BY_ID.boiler)
export const promise = BRAND_PRODUCT_BY_ID.boiler.en.promise
export const promiseFr = BRAND_PRODUCT_BY_ID.boiler.fr.promise
