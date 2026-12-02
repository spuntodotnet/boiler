'use client'

import { ProductHome } from '@spunto/brand-kit/home'

// The home page is an edition of Spunto's brand kit (`@spunto/brand-kit`, its
// `boiler` product): its words, figures and links are decided there, in
// coderhammer/spunto (packages/brand-kit). It draws 3D scenes and reacts to
// the viewport: a client component.
export function Home(props: { product: string; locale: 'en' | 'fr' }) {
  return <ProductHome product={props.product as 'sandbox'} locale={props.locale} />
}
